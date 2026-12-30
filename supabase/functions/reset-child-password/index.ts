import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { child_id, new_password } = await req.json();

    if (typeof child_id !== "string" || typeof new_password !== "string" || !child_id || !new_password) {
      return new Response(
        JSON.stringify({ error: "child_id and new_password are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Mehr als 72 Zeichen kürzt die Verschlüsselung (bcrypt) stillschweigend
    if (new_password.length < 6 || new_password.length > 72) {
      return new Response(
        JSON.stringify({ error: "Passwort muss 6 bis 72 Zeichen lang sein" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Decode JWT to get parent user ID
    const authHeader = req.headers.get("authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Not authenticated" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const token = authHeader.replace("Bearer ", "");
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    let parentId: string;
    {
      const verifyClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
      const { data, error: authErr } = await verifyClient.auth.getUser(token);
      if (authErr || !data?.user) {
        return new Response(JSON.stringify({ error: "Invalid token" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      parentId = data.user.id;
    }

    // Verify parent-child relationship
    const { data: relationship, error: relError } = await supabaseAdmin
      .from("parent_child_relationships")
      .select("id")
      .eq("parent_id", parentId)
      .eq("child_id", child_id)
      .limit(1);

    if (relError || !relationship || relationship.length === 0) {
      return new Response(
        JSON.stringify({ error: "Keine Berechtigung: Kind nicht mit diesem Elternkonto verknüpft" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify child has an internal email (username-based account)
    const { data: userData, error: userError } = await supabaseAdmin.auth.admin.getUserById(child_id);

    if (userError || !userData?.user) {
      return new Response(
        JSON.stringify({ error: "Kind-Konto nicht gefunden" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Nur Kinderkonten mit Benutzername. Wer sich mit eigener E-Mail registriert hat (ältere Kinder), setzt sein
    // Passwort selbst zurück – sonst käme ein verknüpfter Erwachsener in ein fremdes E-Mail-Konto bei LernZeit.
    if (!userData.user.email?.endsWith("@lernzeit.internal")) {
      return new Response(
        JSON.stringify({ error: "Dieses Konto hat eine eigene E-Mail-Adresse. Bitte dort „Passwort vergessen?“ nutzen." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Update password via admin API
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(child_id, {
      password: new_password,
    });

    if (updateError) {
      console.error('reset-child-password update error:', updateError);
      return new Response(
        JSON.stringify({ error: "Passwort konnte nicht aktualisiert werden." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error('reset-child-password error:', err);
    return new Response(
      JSON.stringify({ error: "Passwort konnte nicht zurückgesetzt werden" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
