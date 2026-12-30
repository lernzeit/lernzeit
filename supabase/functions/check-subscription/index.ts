/**
 * Abo-Stand für App und Website: das Web-Abo fragt Stripe, alles andere (Testphase, Geschenkmonate, Käufe im App Store
 * und bei Google Play) steht in `subscriptions`. Ein Kind bekommt den Stand seiner Eltern.
 */
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { premiumLautTabelle, REGELN_OHNE_PREMIUM } from "../_shared/premium-stand.ts";
import { plusMonate } from "../_shared/revenuecat.ts";
import { aboZeiten, kundeMitAbo, type StripeAboAusschnitt } from "../_shared/stripe-abo.ts";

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

const supabaseClient = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } }
);

interface Antwort {
  subscribed: boolean;
  [feld: string]: unknown;
}

/**
 * Premium ist zu Ende: Regeln der Kinder zurück auf den Standard, alle Fächer sichtbar. Hat ein anderes Elternteil
 * Premium, bleiben die gemeinsamen Regeln (30.12.2026; vorher setzte ein abgelaufenes Konto sie trotzdem zurück).
 */
async function regelnZuruecksetzen(stripe: Stripe, parentId: string) {
  const { data: kinder, error } = await supabaseClient
    .from("parent_child_relationships").select("child_id").eq("parent_id", parentId);
  if (error) throw new Error(`Kinder nicht lesbar: ${error.message}`);
  const betroffen = new Set((kinder ?? []).map((k) => k.child_id as string));
  if (!betroffen.size) return;

  const { data: andere, error: andereFehler } = await supabaseClient
    .from("parent_child_relationships").select("child_id, parent_id")
    .in("child_id", [...betroffen]).neq("parent_id", parentId);
  if (andereFehler) throw new Error(`Eltern nicht lesbar: ${andereFehler.message}`);
  for (const elternteil of new Set((andere ?? []).map((a) => a.parent_id as string))) {
    const { data } = await supabaseClient.auth.admin.getUserById(elternteil);
    if (!(await standVon(stripe, elternteil, data?.user?.email, false)).subscribed) continue;
    for (const a of andere ?? []) if (a.parent_id === elternteil) betroffen.delete(a.child_id as string);
  }
  if (!betroffen.size) return;

  const { error: regeln } = await supabaseClient
    .from("child_settings").update(REGELN_OHNE_PREMIUM).in("child_id", [...betroffen]);
  const { error: faecher } = await supabaseClient
    .from("child_subject_visibility").delete().in("child_id", [...betroffen]);
  logStep("Rules reset to defaults", { children: betroffen.size, regeln: regeln?.message, faecher: faecher?.message });
}

const spaeter = (a: string | null, b: string | null) => (!a || (b && Date.parse(b) > Date.parse(a)) ? b : a);

/** Stand laut `subscriptions`. Ist er abgelaufen und fragt das Elternteil selbst, wird herabgestuft. */
async function standLautTabelle(stripe: Stripe, userId: string, selbst: boolean): Promise<Antwort> {
  const { data: zeile, error } = await supabaseClient
    .from("subscriptions")
    .select("plan, status, quelle, store, current_period_end, trial_end, cancel_at")
    .eq("user_id", userId)
    .maybeSingle();
  // Ein Datenbankfehler ist kein „kein Abo“: Die App liest dann ihren letzten Stand.
  if (error) throw new Error(`subscriptions nicht lesbar: ${error.message}`);

  if (zeile && premiumLautTabelle(zeile)) {
    // Bezahltes Web-Abo zu Ende, Geschenkmonate laufen noch: endet, verlängert sich nicht.
    const nurNochGeschenk = zeile.status === "active" && !zeile.quelle;
    return {
      subscribed: true,
      status: zeile.status,
      store: zeile.store,
      subscription_end: spaeter(zeile.current_period_end, zeile.trial_end),
      cancel_at: zeile.cancel_at ?? (nurNochGeschenk ? zeile.trial_end : null),
      trial_end: zeile.trial_end,
    };
  }

  if (selbst && zeile?.plan === "premium" && zeile.status !== "canceled") {
    logStep("Premium expired, downgrading");
    await regelnZuruecksetzen(stripe, userId);
    await supabaseClient
      .from("subscriptions")
      .update({ plan: "free", status: "canceled", updated_at: new Date().toISOString() })
      .eq("user_id", userId);
  }
  // trial_end auch danach: Die App zeigt damit „Testphase vorbei“.
  return { subscribed: false, trial_end: zeile?.trial_end ?? null };
}

/** Wer geworben wurde und jetzt zahlt, bringt der werbenden Familie einen Monat – einmal je Empfehlung. */
async function empfehlungGutschreiben(userId: string) {
  try {
    const { data: refRow } = await supabaseClient
      .from("referrals")
      .select("id, referrer_id, status")
      .eq("referee_id", userId)
      .in("status", ["invited", "active"])
      .maybeSingle();
    if (!refRow?.referrer_id) return;

    // Zuerst belegen, dann gutschreiben: App und Website fragen gleichzeitig ab, sonst gäbe es den Monat doppelt.
    const { data: belegt } = await supabaseClient
      .from("referrals")
      .update({ status: "paying", paid_at: new Date().toISOString() })
      .eq("id", refRow.id)
      .in("status", ["invited", "active"])
      .select("id");
    if (!belegt?.length) return;

    const { data: capped } = await supabaseClient.rpc("cap_referral_grant", {
      p_user_id: refRow.referrer_id, p_requested: 1,
    });
    const months = Number(capped) || 0;
    if (months > 0) {
      const { error } = await supabaseClient.rpc("apply_premium_grant", {
        p_user_id: refRow.referrer_id,
        p_months: months,
        p_reason: "referral_paying",
        p_source_ref: refRow.id,
      });
      if (error) logStep("Referral grant failed", { referral: refRow.id, error: error.message });
    }
    logStep("Referral converted to paying", { referrer: refRow.referrer_id, months });
  } catch (e) {
    logStep("Referral conversion failed", { error: String(e) });
  }
}

/** Stand eines Kontos: laufendes Web-Abo bei Stripe, sonst die eigene Tabelle. */
async function standVon(stripe: Stripe, userId: string, email: string | undefined, selbst: boolean): Promise<Antwort> {
  const { data: gemerkt } = await supabaseClient
    .from("subscriptions").select("stripe_customer_id").eq("user_id", userId).maybeSingle();

  let kunde: string | null;
  let abo: Stripe.Subscription | null;
  try {
    ({ kunde, abo } = await kundeMitAbo(stripe, { kunde: gemerkt?.stripe_customer_id, email }));
  } catch (e) {
    // Stripe nicht erreichbar: Testphase und Store-Käufe gelten trotzdem, herabgestuft wird jetzt niemand.
    const lautTabelle = await standLautTabelle(stripe, userId, false);
    if (lautTabelle.subscribed) return lautTabelle;
    throw e;
  }
  if (!abo) return standLautTabelle(stripe, userId, selbst);

  // Laufzeit steht seit basil am Posten, nicht am Abo — siehe _shared/stripe-abo.ts.
  const zeiten = aboZeiten(abo as unknown as StripeAboAusschnitt);
  const productId = abo.items.data[0].price.product;
  const isPremium = Boolean(productId && PREMIUM_PRODUCT_IDS.includes(productId as string));
  logStep("Subscription found", { status: abo.status, productId, isPremium, end: zeiten.periodeEnde, cancelAt: zeiten.kuendigungZum });

  // Geschenkte Monate hängen hinten an, wie bei Store-Käufen (_shared/revenuecat.ts). Vorher überschrieb sie der
  // nächste Abgleich.
  const { data: geschenke } = await supabaseClient.from("premium_grants").select("months").eq("user_id", userId);
  const monate = (geschenke ?? []).reduce((summe, g) => summe + (Number(g.months) || 0), 0);
  const trialEnd = monate && zeiten.periodeEnde
    ? new Date(plusMonate(Date.parse(zeiten.periodeEnde), monate)).toISOString()
    : toISOString(abo.trial_end);

  const { error: schreibFehler } = await supabaseClient
    .from("subscriptions")
    .upsert({
      user_id: userId,
      plan: isPremium ? "premium" : "free",
      status: abo.status,
      quelle: null,
      store: null,
      store_produkt: null,
      stripe_customer_id: kunde,
      stripe_subscription_id: abo.id,
      current_period_start: zeiten.periodeStart,
      current_period_end: zeiten.periodeEnde,
      cancel_at: zeiten.kuendigungZum,
      // Kauftag fuer den Trichterbericht. Nie auf null zuruecksetzen: Ein
      // Kauf bleibt ein Kauf, auch wenn spaeter gekuendigt wird.
      ...(zeiten.bezahltSeit ? { bezahlt_seit: zeiten.bezahltSeit } : {}),
      trial_end: trialEnd,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
  if (schreibFehler) logStep("Error saving subscription", { error: schreibFehler.message });

  if (isPremium) await empfehlungGutschreiben(userId);

  return {
    subscribed: isPremium,
    product_id: productId,
    status: abo.status,
    subscription_end: zeiten.periodeEnde,
    cancel_at: zeiten.kuendigungZum,
    trial_end: toISOString(abo.trial_end),
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  const antworten = (inhalt: unknown, status = 200) =>
    new Response(JSON.stringify(inhalt), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status });

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not set");

    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    if (!token) return antworten({ subscribed: false });

    const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !userData.user?.email) {
      logStep("Auth failed, returning unsubscribed", { error: userError?.message });
      return antworten({ subscribed: false });
    }
    const user = userData.user;
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    const { data: eltern } = await supabaseClient
      .from("parent_child_relationships")
      .select("parent_id")
      .eq("child_id", user.id)
      .order("created_at");
    if (!eltern?.length) return antworten(await standVon(stripe, user.id, user.email, true));

    // Kind: Premium gilt, sobald ein Elternteil es hat (bis 30.12.2026 zählte bei zweien ein zufälliges). Es liest nur
    // ab; Regeln der Familie zurücksetzen darf erst der Aufruf des Elternteils selbst (26.12.2026).
    let antwort: Antwort = { subscribed: false };
    for (const { parent_id } of eltern) {
      const { data } = await supabaseClient.auth.admin.getUserById(parent_id);
      antwort = await standVon(stripe, parent_id, data?.user?.email, false);
      if (antwort.subscribed) break;
    }
    return antworten(antwort);
  } catch (error) {
    logStep("ERROR", { message: error instanceof Error ? error.message : String(error) });
    return antworten({ error: "Ein unerwarteter Fehler ist aufgetreten." }, 500);
  }
});
