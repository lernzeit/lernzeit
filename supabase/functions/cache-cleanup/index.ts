/**
 * Räumt jede Nacht den gemeinsamen Fragenvorrat auf: Dubletten, gemeldete Fragen, kaputte Zuordnungen, oft
 * ausgelieferte alte Fragen. Was wegfällt, entscheidet `_shared/vorrat-aufraeumen.ts` (mit Tests).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { dubletten, gemeldeteFragen, type Meldung, type VorratsFrage } from "../_shared/vorrat-aufraeumen.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cleanup-secret",
};

const TAG_MS = 24 * 60 * 60 * 1000;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Require service-role bearer to invoke (cron only)
    const bearer = req.headers.get("Authorization")?.replace("Bearer ", "");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!serviceKey || bearer !== serviceKey) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey);

    // Ganzer Vorrat, seitenweise: Eine Abfrage liefert höchstens 1000 Zeilen, der Rest blieb bis 30.12.2026 ungeprüft
    let fragen: VorratsFrage[] = [];
    for (let von = 0; ; von += 1000) {
      const { data, error } = await supabase
        .from("ai_question_cache")
        .select("id, grade, subject, question_text, question_type, task, correct_answer, options, is_active, quality_status, quality_checked_at, times_served, created_at")
        .order("id")
        .range(von, von + 999);
      if (error) throw error;
      fragen.push(...((data ?? []) as VorratsFrage[]));
      if (!data || data.length < 1000) break;
    }

    /** In Hunderterschritten, gibt die Zahl der geänderten Zeilen zurück. */
    const inSchritten = async (ids: string[], aenderung: Record<string, unknown> | null) => {
      let anzahl = 0;
      for (let i = 0; i < ids.length; i += 100) {
        const tabelle = supabase.from("ai_question_cache");
        const { error } = await (aenderung ? tabelle.update(aenderung) : tabelle.delete()).in("id", ids.slice(i, i + 100));
        if (error) console.error("Cache cleanup:", error.message);
        else anzahl += Math.min(100, ids.length - i);
      }
      return anzahl;
    };

    // ── 1. Dubletten ──
    const doppelt = new Set(dubletten(fragen));
    const duplicates_removed = await inSchritten([...doppelt], null);
    fragen = fragen.filter((f) => !doppelt.has(f.id));

    // ── 2. Gemeldete Fragen: widerlegte sperren, die übrigen kommen in die nächste Qualitätsprüfung ──
    const { data: meldungen, error: fbErr } = await supabase
      .from("question_feedback")
      .select("question_content, category, feedback_type, feedback_details, created_at")
      .in("feedback_type", ["wrong_answer", "inappropriate", "wrong_question_type"])
      .order("created_at", { ascending: false })
      .limit(1000);
    if (fbErr) console.error("Feedback fetch error:", fbErr);
    const { falsch, pruefen } = gemeldeteFragen(fragen, (meldungen ?? []) as Meldung[]);
    const reported_cleaned = await inSchritten(falsch, {
      is_active: false, quality_status: "failed", quality_model: "meldung", quality_checked_at: new Date().toISOString(),
      quality_issues: "Gemeldet, die Nachprüfung hat die Lösung widerlegt",
    });
    const reported_recheck = await inSchritten(pruefen, { is_active: false, quality_status: null, quality_checked_at: null });

    // ── 3. Zuordnungen ohne Spalten aus der Lösung ergänzen, unbrauchbare entfernen ──
    let match_fixed = 0;
    const kaputt: string[] = [];
    for (const f of fragen) {
      const o = f.options as { leftItems?: unknown; rightItems?: unknown } | null;
      if (f.question_type !== "MATCH" || (o?.leftItems && o?.rightItems)) continue;
      const loesung = f.correct_answer;
      if (loesung && typeof loesung === "object" && !Array.isArray(loesung) && Object.keys(loesung).length >= 3) {
        const { error } = await supabase
          .from("ai_question_cache")
          .update({
            options: { leftItems: Object.keys(loesung), rightItems: Object.values(loesung).sort(() => Math.random() - 0.5) },
          })
          .eq("id", f.id);
        if (!error) match_fixed++;
      } else {
        kaputt.push(f.id);
      }
    }
    const match_removed = await inSchritten(kaputt, null);

    // ── 4. Mindestens 10-mal ausgeliefert und älter als 30 Tage: Platz für neue, höchstens 200 je Nacht ──
    const alt = fragen.filter((f) => (f.times_served ?? 0) >= 10 && Date.parse(f.created_at) < Date.now() - 30 * TAG_MS);
    const old_rotated = await inSchritten(alt.slice(0, 200).map((f) => f.id), null);

    const results = { duplicates_removed, reported_cleaned, reported_recheck, match_fixed, match_removed, old_rotated, timestamp: new Date().toISOString() };
    console.log("🧹 Cache cleanup completed:", JSON.stringify(results));

    return new Response(JSON.stringify({ success: true, ...results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("❌ Cache cleanup failed:", error);
    return new Response(
      JSON.stringify({ success: false, error: "Cache cleanup failed" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
