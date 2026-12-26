import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { aboZeiten, zugangsAbo, type StripeAboAusschnitt } from "../_shared/stripe-abo.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[CHECK-SUBSCRIPTION] ${step}${detailsStr}`);
};

// All Stripe product IDs that grant LernZeit Premium access.
// Keep legacy IDs so existing subscriptions stay valid.
const PREMIUM_PRODUCT_IDS = [
  "prod_TyldQAhtysrjzz",
  "prod_UrWLAA4HPQAh64",   // LernZeit Premium (Monatlich)
  "prod_UrlOsuHTZZvXgd",   // LernZeit Premium (Jährlich)
];

/**
 * Safely convert a Stripe timestamp (number in seconds or ISO string) to an ISO string.
 */
function toISOString(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === 'number') {
    return new Date(value * 1000).toISOString();
  }
  if (typeof value === 'string') {
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

// Default values matching the DB column defaults
const DEFAULT_CHILD_SETTINGS = {
  weekday_max_minutes: 30,
  weekend_max_minutes: 60,
  math_seconds_per_task: 30,
  german_seconds_per_task: 30,
  english_seconds_per_task: 30,
  geography_seconds_per_task: 30,
  history_seconds_per_task: 30,
  latin_seconds_per_task: 30,
  french_seconds_per_task: 30,
  chemistry_seconds_per_task: 30,
  biology_seconds_per_task: 30,
  physics_seconds_per_task: 30,
};

/**
 * Resets premium settings for all children of a parent when subscription lapses.
 * - child_settings → default values
 * - child_subject_visibility → deleted (all subjects become visible by default)
 */
async function resetPremiumSettings(supabaseClient: any, parentId: string) {
  logStep("Resetting premium settings for parent", { parentId });

  // Reset child_settings to defaults
  const { data: settingsData, error: settingsError } = await supabaseClient
    .from('child_settings')
    .update(DEFAULT_CHILD_SETTINGS)
    .eq('parent_id', parentId);

  if (settingsError) {
    logStep("Error resetting child_settings", { error: settingsError.message });
  } else {
    logStep("child_settings reset to defaults");
  }

  // Delete all custom subject visibility entries (defaults = all visible)
  const { error: visibilityError } = await supabaseClient
    .from('child_subject_visibility')
    .delete()
    .eq('parent_id', parentId);

  if (visibilityError) {
    logStep("Error deleting child_subject_visibility", { error: visibilityError.message });
  } else {
    logStep("child_subject_visibility entries deleted");
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  try {
    logStep("Function started");

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not set");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      logStep("No authorization header, returning unsubscribed");
      return new Response(JSON.stringify({ subscribed: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !userData.user?.email) {
      logStep("Auth failed, returning unsubscribed", { error: userError?.message });
      return new Response(JSON.stringify({ subscribed: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }
    const user = userData.user;
    logStep("User authenticated", { userId: user.id });

    // Check if user is a child – if so, look up parent's email
    let emailToCheck = user.email;
    const { data: relationships } = await supabaseClient
      .from('parent_child_relationships')
      .select('parent_id')
      .eq('child_id', user.id)
      .limit(1);
    const relationship = relationships?.[0] || null;

    if (relationship?.parent_id) {
      const { data: parentUser } = await supabaseClient.auth.admin.getUserById(relationship.parent_id);
      if (parentUser?.user?.email) {
        emailToCheck = parentUser.user.email;
        logStep("Child account, checking parent subscription");
      }
    }

    const parentOrUserId = relationship?.parent_id || user.id;
    // Ein Kind darf den Stand nur ablesen. Regeln der Familie zuruecksetzen darf
    // erst der Aufruf des Elternteils selbst (26.12.2026).
    const istKind = Boolean(relationship?.parent_id);

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const customers = await stripe.customers.list({ email: emailToCheck, limit: 1 });

    if (customers.data.length === 0) {
      logStep("No Stripe customer found");

      // Check local subscriptions table for trial info
      const { data: existingSub } = await supabaseClient
        .from('subscriptions')
        .select('*')
        .eq('user_id', parentOrUserId)
        .maybeSingle();

      if (existingSub && existingSub.plan === 'premium' && existingSub.status !== 'canceled') {
        // Active trial without Stripe customer (local trial)
        const trialEnd = existingSub.trial_end;
        if (trialEnd && new Date(trialEnd) > new Date()) {
          logStep("Local trial still active", { trialEnd, status: existingSub.status });
          return new Response(JSON.stringify({
            subscribed: true,
            status: existingSub.status,
            subscription_end: existingSub.current_period_end,
            trial_end: trialEnd,
          }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 200,
          });
        }

        // Trial expired – reset settings
        logStep("Local trial expired", { reset: !istKind });
        if (!istKind) {
          await resetPremiumSettings(supabaseClient, parentOrUserId);
          await supabaseClient
            .from('subscriptions')
            .update({ plan: 'free', status: 'canceled', updated_at: new Date().toISOString() })
            .eq('user_id', parentOrUserId);
        }
      }

      // Also return trial_end for expired trial banner
      const trialEnd = existingSub?.trial_end || null;
      return new Response(JSON.stringify({ subscribed: false, trial_end: trialEnd }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const customerId = customers.data[0].id;
    logStep("Found Stripe customer", { customerId });

    // Eine Abfrage fuer alle Status statt je einer fuer active und trialing.
    const subscriptions = await stripe.subscriptions.list({
      customer: customerId,
      status: "all",
      limit: 10,
    });
    const activeSub = zugangsAbo(subscriptions.data);

    if (!activeSub) {
      logStep("No active/trialing Stripe subscription found, checking local trial");

      // Check local subscriptions table for an active local trial
      const { data: existingSub } = await supabaseClient
        .from('subscriptions')
        .select('*')
        .eq('user_id', parentOrUserId)
        .maybeSingle();

      if (existingSub && existingSub.plan === 'premium' &&
          existingSub.status !== 'canceled' && existingSub.status !== 'expired') {
        const trialEnd = existingSub.trial_end;
        if (trialEnd && new Date(trialEnd) > new Date()) {
          // Local trial is still active
          logStep("Local trial still active (with Stripe customer)", { trialEnd, status: existingSub.status });
          return new Response(JSON.stringify({
            subscribed: true,
            status: existingSub.status,
            subscription_end: existingSub.current_period_end,
            trial_end: trialEnd,
          }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 200,
          });
        }

        // Trial expired – reset settings
        logStep("Local trial expired", { reset: !istKind });
        if (!istKind) {
          await resetPremiumSettings(supabaseClient, parentOrUserId);
          await supabaseClient
            .from('subscriptions')
            .update({ plan: 'free', status: 'canceled', updated_at: new Date().toISOString() })
            .eq('user_id', parentOrUserId);
        }
      }

      const trialEnd = existingSub?.trial_end || null;
      return new Response(JSON.stringify({ subscribed: false, trial_end: trialEnd }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    // Laufzeit steht seit basil am Posten, nicht am Abo — siehe _shared/stripe-abo.ts.
    const zeiten = aboZeiten(activeSub as unknown as StripeAboAusschnitt);
    const subscriptionEnd = zeiten.periodeEnde;
    const cancelAt = zeiten.kuendigungZum;
    const productId = activeSub.items.data[0].price.product;
    const isPremium = productId && PREMIUM_PRODUCT_IDS.includes(productId as string);
    const trialEnd = toISOString(activeSub.trial_end);

    logStep("Subscription found", {
      status: activeSub.status,
      productId,
      isPremium,
      subscriptionEnd,
      cancelAt,
      trialEnd,
    });

    // Sync to subscriptions table
    await supabaseClient
      .from('subscriptions')
      .upsert({
        user_id: parentOrUserId,
        plan: isPremium ? 'premium' : 'free',
        status: activeSub.status,
        stripe_customer_id: customerId,
        stripe_subscription_id: activeSub.id,
        current_period_start: zeiten.periodeStart,
        current_period_end: subscriptionEnd,
        cancel_at: cancelAt,
        // Kauftag fuer den Trichterbericht. Nie auf null zuruecksetzen: Ein
        // Kauf bleibt ein Kauf, auch wenn spaeter gekuendigt wird.
        ...(zeiten.bezahltSeit ? { bezahlt_seit: zeiten.bezahltSeit } : {}),
        trial_end: trialEnd,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });

    // Referral conversion: if user became paying premium, credit the referrer
    if (isPremium && (activeSub.status === 'active' || activeSub.status === 'trialing')) {
      try {
        const { data: refRow } = await supabaseClient
          .from('referrals')
          .select('id, referrer_id, status')
          .eq('referee_id', parentOrUserId)
          .in('status', ['invited', 'active'])
          .maybeSingle();
        if (refRow?.referrer_id) {
          const { data: capped } = await supabaseClient.rpc('cap_referral_grant', {
            p_user_id: refRow.referrer_id, p_requested: 1,
          });
          const months = Number(capped) || 0;
          if (months > 0) {
            await supabaseClient.rpc('apply_premium_grant', {
              p_user_id: refRow.referrer_id,
              p_months: months,
              p_reason: 'referral_paying',
              p_source_ref: refRow.id,
            });
          }
          await supabaseClient
            .from('referrals')
            .update({ status: 'paying', paid_at: new Date().toISOString() })
            .eq('id', refRow.id);
          logStep("Referral converted to paying", { referrer: refRow.referrer_id, months });
        }
      } catch (e) {
        logStep("Referral conversion failed", { error: String(e) });
      }
    }

    return new Response(JSON.stringify({
      subscribed: isPremium,
      product_id: productId,
      status: activeSub.status,
      subscription_end: subscriptionEnd,
      cancel_at: cancelAt,
      trial_end: trialEnd,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logStep("ERROR", { message: errorMessage });
    return new Response(JSON.stringify({ error: "Ein unerwarteter Fehler ist aufgetreten." }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
