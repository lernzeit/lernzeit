import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { premiumLautTabelle } from "../_shared/premium-stand.ts";
import { kundeMitAbo, verlaengertSich } from "../_shared/stripe-abo.ts";
import { erlaubterPreis } from "../_shared/stripe-preise.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[CREATE-CHECKOUT] ${step}${detailsStr}`);
};

const ALLOWED_ORIGINS = [
  "https://lernzeit.app",
  "https://www.lernzeit.app",
  "https://lernzeit.lovable.app",
];
const DEFAULT_ORIGIN = "https://lernzeit.app";
const resolveOrigin = (req: Request): string => {
  const raw = req.headers.get("origin") ?? "";
  return ALLOWED_ORIGINS.includes(raw) ? raw : DEFAULT_ORIGIN;
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );
  const ablehnen = (error: string, status: number) =>
    new Response(JSON.stringify({ error }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status });

  try {
    logStep("Function started");

    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data } = await supabaseClient.auth.getUser(token);
    const user = data.user;
    if (!user?.email) throw new Error("User not authenticated or email not available");
    logStep("User authenticated", { userId: user.id });

    // Ohne Angabe gilt der Monatspreis; fremde Preise werden abgelehnt.
    const body = await req.json().catch(() => null);
    const priceId = erlaubterPreis(body?.price_id);
    if (!priceId) {
      logStep("Price rejected");
      return ablehnen("Dieses Abo gibt es nicht.", 400);
    }
    logStep("Selected price", { priceId });

    const [{ data: profil }, { data: zeile }] = await Promise.all([
      supabaseClient.from("profiles").select("role").eq("id", user.id).maybeSingle(),
      supabaseClient.from("subscriptions")
        .select("plan, status, quelle, trial_end, cancel_at, stripe_customer_id").eq("user_id", user.id).maybeSingle(),
    ]);
    if (profil?.role === "child") return ablehnen("Ein Abo kann nur ein Elternkonto abschließen.", 403);

    // Nie zweimal bezahlen lassen (zweiter Tab, Kauf in der App und danach auf der Website)
    if (zeile?.quelle === "revenuecat" && !zeile.cancel_at && premiumLautTabelle(zeile)) {
      return ablehnen("Du hast schon ein laufendes Abo aus dem App Store oder von Google Play.", 409);
    }

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    const { kunde, abo } = await kundeMitAbo<Stripe.Subscription>(
      stripe, { kunde: zeile?.stripe_customer_id, email: user.email }, ["active", "trialing", "past_due"],
    );
    if (abo && verlaengertSich(abo)) {
      return ablehnen(
        abo.status === "past_due"
          ? "Dein Abo läuft noch, nur die letzte Zahlung hat nicht geklappt. Bitte aktualisiere deine Zahlungsdaten."
          : "Du hast schon ein laufendes Abo.",
        409,
      );
    }
    const customerId = kunde ?? undefined;
    logStep("Customer lookup", { customerId: customerId || "new" });

    const origin = resolveOrigin(req);
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      customer_email: customerId ? undefined : user.email,
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      mode: "subscription",
      success_url: `${origin}/?checkout=success`,
      cancel_url: `${origin}/`,
    });
    logStep("Checkout session created", { sessionId: session.id });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logStep("ERROR", { message: errorMessage });
    return new Response(JSON.stringify({ error: "Checkout konnte nicht gestartet werden." }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
