/**
 * Guthaben je KI-Anbieter für Admins (LernZeit-Cockpit). Nur lesend, kein KI-Aufruf;
 * Schlüssel und Rohfehler der Anbieter verlassen die Funktion nie.
 */
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { HINWEIS_GEMINI, HINWEIS_PRIVATEMODE, holeOpenRouter } from '../_shared/ki-guthaben.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const dienst = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Nicht angemeldet' }, 401);

    if (token !== dienst) {
      const sb = createClient(url, dienst);
      const { data: { user } } = await sb.auth.getUser(token);
      if (!user) return json({ error: 'Nicht angemeldet' }, 401);
      const { data: istAdmin } = await sb.rpc('has_role', { _user_id: user.id, _role: 'admin' });
      if (istAdmin !== true) return json({ error: 'Nur für Admins' }, 403);
    }

    const openrouter = await holeOpenRouter(
      Deno.env.get('OPENROUTER_MANAGEMENT_KEY') || Deno.env.get('OPENROUTER_API_KEY'),
    );
    return json({
      anbieter: [
        openrouter,
        { anbieter: 'gemini_direct', guthaben_usd: null, hinweis: HINWEIS_GEMINI },
        { anbieter: 'privatemode', guthaben_usd: null, hinweis: HINWEIS_PRIVATEMODE },
      ],
    });
  } catch (e) {
    console.error('ki-guthaben', e instanceof Error ? e.name : 'Fehler');
    return json({ error: 'Guthaben gerade nicht abrufbar' }, 500);
  }
});
