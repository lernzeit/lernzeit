// Fragt Eltern, bei denen LernZeit stecken geblieben ist, einmal per E-Mail, was gefehlt hat.
//
// Auswahl in nachfrage_auswahl() (Migration 20261229222000_nachfrage.sql): nur Elternkonten mit Hinweis bei der
// Registrierung, ohne Testkonten, hoechstens eine Mail je Konto. Schalter: agenten_schalter "abwanderung" im Cockpit.
// Antworten gehen an info@lernzeit.app und erscheinen im Postfach des Cockpits.
//
// Aufruf nur mit dem Service-Role-Schluessel (Cron nachfrage-taeglich). Body:
//   {}                                              Probelauf: zaehlt nur
//   { "senden": true }                              verschickt und protokolliert
//   { "test_an": "x@lernzeit.app", "stufe": "…" }   Beispielmail an eine eigene Adresse
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { nachfrage, STUFEN, type Stufe } from "../_shared/nachfrage-vorlagen.ts";

const APP = Deno.env.get("ONESIGNAL_APP_ID") ?? "";
const KEY = Deno.env.get("ONESIGNAL_REST_API_KEY") ?? "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const supabase = createClient(Deno.env.get("SUPABASE_URL")!, SERVICE);
/** Obergrenze je Lauf, falls die Auswahl einmal falsch greift. */
const HOECHSTENS = 10;

interface Kandidat { user_id: string; email: string; name: string | null; stufe: Stufe; registriert_am: string }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function senden(k: Omit<Kandidat, "user_id">, idempotenz?: string): Promise<{ ok: boolean; id: string | null; antwort: string }> {
  const mail = nachfrage(k.stufe, { name: k.name, registriertAm: k.registriert_am });
  const res = await fetch("https://api.onesignal.com/notifications", {
    method: "POST",
    headers: { Authorization: `Key ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      app_id: APP, name: `nachfrage ${k.stufe}`, email_to: [k.email],
      email_subject: mail.betreff, email_preheader: mail.vorschau, email_body: mail.html,
      email_from_name: "LernZeit", email_from_address: "hallo@post.lernzeit.app",
      email_reply_to_address: "info@lernzeit.app", email_sender_domain: "post.lernzeit.app",
      disable_email_click_tracking: true,
      // Abgemeldete Adressen bekommen nichts; nur Beispielmails an eigene Adressen (ohne Idempotenz) gehen trotzdem.
      include_unsubscribed: !idempotenz,
      ...(idempotenz ? { idempotency_key: idempotenz } : {}),
    }),
  });
  const antwort = await res.text();
  let id: string | null = null;
  try {
    const j = JSON.parse(antwort);
    id = typeof j.id === "string" && j.id ? j.id : null;
    if (j.errors) return { ok: false, id, antwort };
  } catch { /* Antwort bleibt als Text im Protokoll */ }
  return { ok: res.ok && id !== null, id, antwort };
}

Deno.serve(async (req) => {
  if (!SERVICE || req.headers.get("Authorization") !== `Bearer ${SERVICE}`) return json({ error: "Nicht berechtigt" }, 401);
  if (!APP || !KEY) return json({ error: "OneSignal ist nicht eingerichtet" }, 500);
  let body: { senden?: boolean; test_an?: string; stufe?: Stufe } = {};
  try { body = await req.json(); } catch { /* leerer Body = Probelauf */ }

  if (body.test_an) {
    const an = body.test_an.trim().toLowerCase();
    if (!/^[a-z0-9._+-]+@lernzeit\.app$/.test(an)) return json({ error: "Beispielmails nur an Adressen unter lernzeit.app" }, 400);
    const stufen = body.stufe ? STUFEN.filter((s) => s === body.stufe) : STUFEN;
    const ergebnisse = [];
    for (const stufe of stufen) ergebnisse.push({ stufe, ok: (await senden({ email: an, name: "Alex", stufe, registriert_am: new Date().toISOString() })).ok });
    return json({ test: true, ergebnisse });
  }

  const { data: erlaubt, error: schalterFehler } = await supabase.rpc("agent_erlaubt", { p_agent: "abwanderung" });
  if (schalterFehler) return json({ error: schalterFehler.message }, 500);
  if (!erlaubt) return json({ gesendet: 0, grund: "ausgeschaltet" });

  const { data, error } = await supabase.rpc("nachfrage_auswahl");
  if (error) return json({ error: error.message }, 500);
  const kandidaten = (data ?? []) as Kandidat[];
  if (!body.senden) {
    const jeStufe: Record<string, number> = {};
    for (const k of kandidaten) jeStufe[k.stufe] = (jeStufe[k.stufe] ?? 0) + 1;
    return json({ probelauf: true, anzahl: kandidaten.length, je_stufe: jeStufe });
  }

  const ergebnis = { gesendet: 0, fehler: 0, uebersprungen: 0, ausgelassen: Math.max(0, kandidaten.length - HOECHSTENS) };
  for (const k of kandidaten.slice(0, HOECHSTENS)) {
    // Erst protokollieren, dann senden: Der Schluessel user_id verhindert eine zweite Mail an dasselbe Konto.
    const { error: insErr } = await supabase.from("nachfrage_versand").insert({ user_id: k.user_id, stufe: k.stufe });
    if (insErr) { ergebnis.uebersprungen++; continue; }
    let r: { ok: boolean; id: string | null; antwort: string };
    try { r = await senden(k, k.user_id); } catch (e) { r = { ok: false, id: null, antwort: String(e) }; }
    await supabase.from("nachfrage_versand")
      .update({ status: r.ok ? "gesendet" : "fehler", onesignal_id: r.id, fehler: r.ok ? null : r.antwort.slice(0, 1000) })
      .eq("user_id", k.user_id);
    if (r.ok) ergebnis.gesendet++; else ergebnis.fehler++;
  }
  console.log("nachfrage-mails", JSON.stringify(ergebnis));
  return json(ergebnis);
});
