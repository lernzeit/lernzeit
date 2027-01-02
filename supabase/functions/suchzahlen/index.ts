/** Holt woechentlich die Zahlen der Google Search Console und legt sie in `suchzahlen` ab. Nur Service-Rolle; gibt keine Zahlen zurueck. */
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { holeSuchzahlen, zugang } from '../_shared/suchzahlen.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

serve(async (req) => {
  const dienst = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  if ((req.headers.get('Authorization') ?? '') !== `Bearer ${dienst}`) return json({ error: 'Nicht erlaubt' }, 401);
  const schluessel = Deno.env.get('SEARCH_CONSOLE_SCHLUESSEL');
  if (!schluessel) return json({ ok: false, grund: 'schluessel_fehlt' });
  try {
    const jetzt = new Date();
    const karte = await fetch('https://lernzeit.app/sitemap.xml').then((r) => (r.ok ? r.text() : '')).catch(() => '');
    const stand = await holeSuchzahlen(await zugang(schluessel, jetzt), jetzt, karte);
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, dienst);
    const { error } = await sb.from('suchzahlen').insert({ quelle: 'auto', ...stand });
    if (error) throw new Error('speichern');
    return json({ ok: true, von: stand.von, bis: stand.bis, begriffe: stand.daten.begriffe.length });
  } catch (e) {
    // Nur kurze eigene Kennungen, nie Antworten von Google oder Teile des Schluessels.
    const grund = e instanceof Error && /^(anmeldung|google)_\d+$|^(keine_freigabe|speichern|schluessel_[a-z]+(_[a-z]+)?)$/.test(e.message) ? e.message : 'netz_oder_unbekannt';
    console.error('suchzahlen', grund);
    return json({ ok: false, grund }, 500);
  }
});
