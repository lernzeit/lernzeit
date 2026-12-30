/**
 * Täglich 03:00 UTC (Cron): Welche geworbenen Familien sind jetzt aktiv? Die werbende bekommt dafür einen Monat Premium.
 *
 * Geworben wird ein Elternkonto, gelernt wird auf den Konten der Kinder. Bis 30.12.2026 zählten hier nur Runden des
 * Elternkontos selbst – so wurde nie eine Empfehlung aktiv.
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";
import { type Empfehlung, empfehlungWeiter, istAktiv } from "../_shared/empfehlung.ts";

const json = (inhalt: unknown, status = 200) =>
  new Response(JSON.stringify(inhalt), { status, headers: { "Content-Type": "application/json" } });

/** Lernrunden der geworbenen Familie seit der Einladung. Kinder, die auch zur werbenden gehören, zählen nicht. */
async function rundenSeit(db: SupabaseClient, e: Empfehlung & { referee_id: string; created_at: string }): Promise<string[]> {
  const { data: kinder, error } = await db.from("parent_child_relationships")
    .select("child_id, parent_id").in("parent_id", [e.referee_id, e.referrer_id]);
  if (error) throw error;
  const eigene = new Set(kinder.filter((k) => k.parent_id === e.referrer_id).map((k) => k.child_id));
  const ids = kinder.map((k) => k.child_id).filter((id) => !eigene.has(id));
  if (!ids.length) return [];
  const { data: runden, error: fehler } = await db.from("game_sessions")
    .select("created_at").in("user_id", ids).gte("created_at", e.created_at).order("created_at");
  if (fehler) throw fehler;
  return runden.map((r) => r.created_at);
}

Deno.serve(async (req) => {
  // Nur Server (Cron)
  const schluessel = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!schluessel || req.headers.get("Authorization") !== `Bearer ${schluessel}`) {
    return json({ error: "Unauthorized" }, 401);
  }
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", schluessel, { auth: { persistSession: false } });

  const { data: offen, error } = await db.from("referrals")
    .select("id, referrer_id, referee_id, status, created_at").eq("status", "invited").order("created_at");
  if (error) {
    console.error("[CHECK-REFERRAL]", error.message);
    return json({ error: "Empfehlungen nicht lesbar" }, 500);
  }

  let aktiv = 0, fehler = 0;
  for (const e of offen) {
    try {
      if (!istAktiv(e.created_at, await rundenSeit(db, e))) continue;
      const monate = await empfehlungWeiter(db, e, "active");
      if (monate === null) continue;
      aktiv++;
      console.log(`[CHECK-REFERRAL] ${e.id} aktiv, ${monate} Monate für ${e.referrer_id}`);
    } catch (f) {
      fehler++;
      console.error(`[CHECK-REFERRAL] ${e.id}:`, String((f as Error)?.message ?? f));
    }
  }
  console.log(`[CHECK-REFERRAL] ${offen.length} offen, ${aktiv} aktiv geworden, ${fehler} Fehler`);
  return json({ ok: fehler === 0, offen: offen.length, aktiv, fehler });
});
