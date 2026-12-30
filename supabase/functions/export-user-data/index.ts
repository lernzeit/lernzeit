/**
 * Datenexport nach Art. 20 DSGVO (Website: /support, angemeldet).
 *
 * Die Tabellen sucht `nutzerdaten_export()` in der Datenbank selbst zusammen: jede, die auf ein Konto verweist. Bis
 * 30.12.2026 stand hier eine Liste von Hand, in der über 20 Tabellen fehlten.
 */
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (inhalt: unknown, status = 200, mehr: Record<string, string> = {}) =>
  new Response(JSON.stringify(inhalt, null, 2), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", ...mehr },
  });

/** Diese stehen wie bisher neben `account`, weil sie auch andere Personen betreffen. */
const EIGENE_ABSCHNITTE = ["parent_child_relationships", "referrals", "screen_time_requests", "learning_plans"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: angemeldet, error: anmeldeFehler } = token
      ? await admin.auth.getUser(token)
      : { data: { user: null }, error: null };
    if (anmeldeFehler || !angemeldet.user) return json({ error: "Unauthorized" }, 401);
    const { id: userId, email, created_at, last_sign_in_at, app_metadata } = angemeldet.user;

    const { data, error } = await admin.rpc("nutzerdaten_export", { p_nutzer: userId });
    if (error) throw error;
    const account = { ...(data as Record<string, unknown[]>) };
    const abschnitte: Record<string, unknown[]> = {};
    for (const name of EIGENE_ABSCHNITTE) {
      abschnitte[name] = account[name] ?? [];
      delete account[name];
    }

    console.log(`[EXPORT-USER-DATA] ${userId}: ${Object.keys(account).length + EIGENE_ABSCHNITTE.length} Tabellen`);
    return json({
      meta: {
        export_format: "json",
        export_version: "1.1",
        generated_at: new Date().toISOString(),
        legal_basis: "DSGVO Art. 20 (Recht auf Datenübertragbarkeit)",
        user_id: userId,
        user_email: email ?? null,
        notice:
          "Diese Datei enthält alle personenbezogenen Daten, die LernZeit in seiner Datenbank zu diesem Konto gespeichert hat.",
        not_included:
          "Aus Sicherheitsgründen fehlen nur technische Schlüssel: Passwort (liegt nur verschlüsselt vor), Schlüssel für den Elterncode, für „Eltern fragen“ und für die Knöpfe an Mitteilungen.",
      },
      login: { email: email ?? null, created_at, last_sign_in_at, providers: app_metadata?.providers ?? [] },
      account,
      ...abschnitte,
    }, 200, { "Content-Disposition": `attachment; filename="lernzeit-datenexport-${userId}.json"` });
  } catch (e) {
    console.error("[EXPORT-USER-DATA] Fehler:", (e as Error)?.message ?? e);
    return json({ error: "Daten-Export konnte nicht erstellt werden." }, 500);
  }
});
