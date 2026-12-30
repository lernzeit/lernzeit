/**
 * Konto endgültig löschen (App: „Account löschen“, Website: /support).
 *
 * Eingabe, freiwillig: `{ kinder: true }` löscht auch die Konten der verknüpften Kinder, die danach kein Elternteil
 * mehr hätten. Ohne die Angabe (App-Versionen bis 2.2.0) bleiben sie bestehen.
 *
 * Den Rest erledigt die Datenbank: Alle Tabellen mit Personenbezug hängen mit „on delete cascade“ am Konto (Migration
 * 20261230120000). Bis 30.12.2026 zählte diese Funktion Tabellen einzeln auf; rund 20 fehlten, und die Konten der
 * Kinder blieben entgegen der Zusage auf der Website immer bestehen.
 */
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { kundeMitAbo, verlaengertSich } from "../_shared/stripe-abo.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (inhalt: unknown, status = 200) =>
  new Response(JSON.stringify(inhalt), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Nur Kennungen protokollieren, nie E-Mail-Adressen
const log = (schritt: string, details?: unknown) =>
  console.log(`[DELETE-ACCOUNT] ${schritt}${details ? ` - ${JSON.stringify(details)}` : ""}`);

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

/** Verlängert sich noch ein Web-Abo? Dann liefe die Abbuchung ohne Konto weiter. Wirft, wenn Stripe nicht antwortet. */
async function aboLaeuft(kunde: string | null, email: string | undefined): Promise<boolean> {
  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, { apiVersion: "2025-08-27.basil" });
  // Bereits gekündigte Abos laufen nur noch aus und halten die Löschung nicht auf (06.10.2026)
  const { abo } = await kundeMitAbo<Stripe.Subscription>(
    stripe, { kunde, email }, ["active", "trialing", "past_due", "unpaid"], verlaengertSich,
  );
  return Boolean(abo);
}

/** Verknüpfte Kinder, die ohne dieses Elternteil keines mehr hätten. */
async function kinderOhneAnderesElternteil(parentId: string): Promise<string[]> {
  const { data: eigene, error } = await admin
    .from("parent_child_relationships").select("child_id").eq("parent_id", parentId);
  if (error) throw error;
  const ids = [...new Set((eigene ?? []).map((k) => k.child_id as string))];
  if (!ids.length) return [];
  const [{ data: andere, error: f1 }, { data: profile, error: f2 }] = await Promise.all([
    admin.from("parent_child_relationships").select("child_id").in("child_id", ids).neq("parent_id", parentId),
    admin.from("profiles").select("id").in("id", ids).eq("role", "child"),
  ]);
  if (f1 || f2) throw f1 ?? f2;
  const versorgt = new Set((andere ?? []).map((a) => a.child_id as string));
  return (profile ?? []).map((p) => p.id as string).filter((id) => !versorgt.has(id));
}

/** Geräte und Kennung auch bei OneSignal entfernen. Scheitert das, bleibt die Löschung hier trotzdem gültig. */
async function beiOneSignalLoeschen(userId: string) {
  const app = Deno.env.get("ONESIGNAL_APP_ID");
  const schluessel = Deno.env.get("ONESIGNAL_REST_API_KEY");
  if (!app || !schluessel) return;
  try {
    const antwort = await fetch(`https://api.onesignal.com/apps/${app}/users/by/external_id/${userId}`, {
      method: "DELETE",
      headers: { Authorization: `Key ${schluessel}` },
      signal: AbortSignal.timeout(5000),
    });
    await antwort.body?.cancel();
    log("OneSignal", { userId, status: antwort.status }); // 404: hatte nie ein Gerät
  } catch (e) {
    log("OneSignal nicht erreichbar", { userId, fehler: String(e) });
  }
}

async function kontoLoeschen(userId: string) {
  // Zuerst die Verknüpfungen: Der Trigger übergibt dabei Regeln und Lernpläne an das andere Elternteil.
  const { error: verknuepfung } = await admin.from("parent_child_relationships").delete().eq("parent_id", userId);
  if (verknuepfung) throw verknuepfung;
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw error;
  await beiOneSignalLoeschen(userId);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: angemeldet, error: anmeldeFehler } = token
      ? await admin.auth.getUser(token)
      : { data: { user: null }, error: null };
    if (anmeldeFehler || !angemeldet.user) return json({ error: "Unauthorized" }, 401);
    const { id: userId, email } = angemeldet.user;
    const eingabe = await req.json().catch(() => null) as { kinder?: unknown } | null;
    log("Start", { userId, kinder: eingabe?.kinder === true });

    const [{ data: abo, error: aboFehler }, { data: profil, error: profilFehler }] = await Promise.all([
      admin.from("subscriptions").select("plan, status, quelle, stripe_customer_id").eq("user_id", userId).maybeSingle(),
      admin.from("profiles").select("role").eq("id", userId).maybeSingle(),
    ]);
    if (aboFehler || profilFehler) throw aboFehler ?? profilFehler;

    // Kinder haben nie ein eigenes Web-Abo
    if (profil?.role !== "child") {
      let laeuft: boolean;
      try {
        laeuft = await aboLaeuft(abo?.stripe_customer_id ?? null, email);
      } catch (e) {
        log("Stripe nicht erreichbar", { userId, fehler: String(e) });
        // Nur aufhalten, wenn laut eigener Tabelle ein Web-Abo laufen könnte
        if (abo?.stripe_customer_id && abo.plan === "premium" && abo.status !== "canceled" && abo.quelle !== "revenuecat") {
          return json({
            error: "abo_pruefung",
            message: "Dein Abo lässt sich gerade nicht prüfen. Bitte versuch es in ein paar Minuten noch einmal.",
          }, 503);
        }
        laeuft = false;
      }
      if (laeuft) {
        log("Abo läuft noch, nicht gelöscht", { userId });
        return json({
          error: "active_subscription",
          message:
            "Du hast noch ein laufendes Premium-Abo. Bitte kündige es zuerst unter Abo → „Abo kündigen“, danach kannst du dein Konto löschen.",
        }, 400);
      }
    }

    // Kinder zuerst: Geht dabei etwas schief, gibt es noch ein Elternteil, das es noch einmal versuchen kann.
    const kinder = eingabe?.kinder === true ? await kinderOhneAnderesElternteil(userId) : [];
    let geloescht = 0;
    for (const kind of kinder) {
      try {
        await kontoLoeschen(kind);
        geloescht++;
      } catch (e) {
        log("Kinderkonto nicht gelöscht", { userId, kind, fehler: String((e as Error)?.message ?? e) });
        return json({
          error: "kinder",
          message: geloescht
            ? `${geloescht} von ${kinder.length} Kinder-Konten sind gelöscht, dein Konto besteht noch. Bitte versuch es noch einmal.`
            : "Die Konten deiner Kinder konnten nicht gelöscht werden. Dein Konto besteht noch. Bitte versuch es noch einmal.",
        }, 500);
      }
    }

    await kontoLoeschen(userId);
    log("Gelöscht", { userId, kinder: geloescht });
    return json({ success: true, kinder: geloescht });
  } catch (e) {
    log("Fehler", { fehler: String((e as Error)?.message ?? e) });
    return json({
      error: "Fehler beim Löschen",
      message: "Das Konto konnte nicht gelöscht werden. Bitte versuch es noch einmal oder schreib an info@lernzeit.app.",
    }, 500);
  }
});
