import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { pruefeKinderkonto } from "../_shared/kinderkonto.ts";
import { enforceSignupLimit } from "../_shared/signup-limit.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

/**
 * Legt ein Kinderkonto ohne E-Mail-Adresse an. Ein Kind darf sich seit 08/2026 auch ohne Einladungscode registrieren,
 * eine Berechtigung laesst sich hier also nicht pruefen. Weil die Admin-API die Ratenbegrenzung von Supabase Auth
 * umgeht, gilt die eigene Bremse fuer jeden Aufruf – und zwar VOR der Code-Pruefung: Bis 30.12.2026 kam die zuerst,
 * damit liessen sich die sechsstelligen Codes hier unbegrenzt durchprobieren.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const konto = pruefeKinderkonto(await req.json().catch(() => null));
    if ("fehler" in konto) return json({ error: konto.fehler }, 400);

    const blocked = await enforceSignupLimit(supabaseAdmin, req, corsHeaders);
    if (blocked) return blocked;

    // Ein Code ist optional. Wird einer mitgeschickt, muss er stimmen — sonst
    // scheitert das Kind spaeter beim Verknuepfen und versteht nicht, warum.
    if (konto.code) {
      const { data: codeRow } = await supabaseAdmin
        .from("invitation_codes")
        .select("id")
        .eq("code", konto.code)
        .eq("is_used", false)
        .gt("expires_at", new Date().toISOString())
        .limit(1)
        .maybeSingle();

      if (!codeRow) {
        console.warn("[confirm-child-account] Einladungscode abgelehnt");
        return json({
          error: "Dieser Einladungscode ist ungültig oder abgelaufen. Bitte lass dir von deinen Eltern einen neuen geben.",
        }, 400);
      }
    }

    // "_" ist in LIKE ein Platzhalter: Ohne die Schraegstriche galt "max_1" als vergeben, sobald es "maxa1" gab
    const { data: existing } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .ilike("username", konto.username.replace(/_/g, "\\_"))
      .limit(1);
    if (existing && existing.length > 0) return json({ error: "Dieser Benutzername ist bereits vergeben." }, 409);

    // Create user with admin API - auto-confirmed, no email sent
    const { data: userData, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: konto.email,
      password: konto.password,
      email_confirm: true,
      user_metadata: {
        name: konto.name,
        role: "child", // hardcoded — never trust client
        grade: konto.grade,
        username: konto.username,
      },
    });

    if (createError) {
      console.error("[confirm-child-account] createUser error:", createError);
      return json({ error: "Konto konnte nicht erstellt werden." }, 400);
    }

    return json({ success: true, user_id: userData.user.id });
  } catch (err) {
    console.error("[confirm-child-account] error:", err);
    return json({ error: "Ein unerwarteter Fehler ist aufgetreten." }, 500);
  }
});
