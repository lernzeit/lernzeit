import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const log = (s: string, d?: unknown) => console.log(`[CHECK-REFERRAL] ${s}`, d ?? "");

async function processReferee(supabase: any, refereeId: string) {
  const { data: refs } = await supabase
    .from("referrals")
    .select("id, referrer_id, referee_id, status, created_at")
    .eq("referee_id", refereeId)
    .eq("status", "invited");

  if (!refs || refs.length === 0) return;

  for (const ref of refs) {
    // Aktiv ist ein Konto nach 7 Tagen mit Runden an mindestens 3 verschiedenen
    // Tagen. Den Tag setzt die Datenbank (runde_absichern). Bis 26.12.2026
    // genuegten 20 „richtige“ Antworten, und die meldet das Geraet selbst.
    const ageDays =
      (Date.now() - new Date(ref.created_at).getTime()) / 86400000;

    // Runden liegen seit 08/2025 in game_sessions; learning_sessions wird nicht
    // mehr beschrieben, bleibt aber wegen der Altdaten in der Auswertung.
    const [legacySessions, gameSessions] = await Promise.all([
      supabase.from("learning_sessions").select("created_at").eq("user_id", refereeId),
      supabase.from("game_sessions").select("created_at").eq("user_id", refereeId),
    ]);
    const sessions = [...(legacySessions.data ?? []), ...(gameSessions.data ?? [])];
    const lerntage = new Set(sessions.map((r: any) => String(r.created_at).slice(0, 10))).size;

    const activated = ageDays >= 7 && lerntage >= 3;

    if (!activated) continue;

    // Grant +1 month to referrer (capped)
    const { data: cappedMonths } = await supabase.rpc("cap_referral_grant", {
      p_user_id: ref.referrer_id,
      p_requested: 1,
    });
    const months = Number(cappedMonths) || 0;
    if (months > 0) {
      await supabase.rpc("apply_premium_grant", {
        p_user_id: ref.referrer_id,
        p_months: months,
        p_reason: "referral_active",
        p_source_ref: ref.id,
      });
    }
    await supabase
      .from("referrals")
      .update({ status: "active", activated_at: new Date().toISOString() })
      .eq("id", ref.id);
    log("Activated referral", { id: ref.id, months });

    // Milestone check
    const { count: activeCount } = await supabase
      .from("referrals")
      .select("id", { count: "exact", head: true })
      .eq("referrer_id", ref.referrer_id)
      .in("status", ["active", "paying"]);

    const totalActive = activeCount ?? 0;
    for (const ms of [3, 5]) {
      if (totalActive >= ms) {
        const { data: existing } = await supabase
          .from("referral_milestones")
          .select("user_id")
          .eq("user_id", ref.referrer_id)
          .eq("milestone", ms)
          .maybeSingle();
        if (!existing) {
          const { data: cap } = await supabase.rpc("cap_referral_grant", {
            p_user_id: ref.referrer_id,
            p_requested: 1,
          });
          const m = Number(cap) || 0;
          if (m > 0) {
            await supabase.rpc("apply_premium_grant", {
              p_user_id: ref.referrer_id,
              p_months: m,
              p_reason: `milestone_${ms}`,
              p_source_ref: ref.id,
            });
          }
          await supabase
            .from("referral_milestones")
            .insert({ user_id: ref.referrer_id, milestone: ms });
          log("Milestone reached", { user: ref.referrer_id, milestone: ms });
        }
      }
    }
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Restrict to service-role bearer (cron / internal calls only)
  const bearer = req.headers.get("Authorization")?.replace("Bearer ", "");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!serviceKey || bearer !== serviceKey) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 401,
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    serviceKey,
    { auth: { persistSession: false } },
  );

  try {
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    if (body?.user_id) {
      await processReferee(supabase, body.user_id);
    } else {
      // Process all open referrals (cron)
      const { data: openRefs } = await supabase
        .from("referrals")
        .select("referee_id")
        .eq("status", "invited");
      const unique = Array.from(new Set((openRefs ?? []).map((r: any) => r.referee_id)));
      for (const id of unique) {
        await processReferee(supabase, id);
      }
      log("Cron pass complete", { processed: unique.length });
    }
    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (e) {
    log("ERROR", String(e));
    return new Response(JSON.stringify({ error: "Internal error" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  }
});