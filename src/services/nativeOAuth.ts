/**
 * Anmeldung mit Google (und Apple auf Android) in der nativen App.
 *
 * Befund vom 27.09.2026 (TestFlight, iOS): Die Anmeldung mit Google landete
 * in Safari und blieb dort. Ursache: In der App ist `window.location.origin`
 * nicht https://lernzeit.app, sondern `capacitor://localhost`. Die App leitete
 * ihre eigene Ansicht zu Google um — Capacitor öffnet fremde Adressen in
 * Safari —, und die Rücksprungadresse `capacitor://localhost/` stand nicht
 * auf Supabases Liste. Supabase fiel auf die Website zurück; nichts führte
 * zurück in die App.
 *
 * Der Weg jetzt:
 *   1. Supabase liefert die Google-Adresse, OHNE selbst weiterzuleiten
 *      (`skipBrowserRedirect`).
 *   2. Sie öffnet sich in einem Browserfenster innerhalb der App
 *      (@capacitor/browser: SFSafariViewController bzw. Custom Tab).
 *   3. Google/Supabase springen zurück an `de.lernzeit.app://auth`. Das
 *      Schema ist in iOS (codemagic.yaml, Info.plist) und Android
 *      (AndroidManifest.xml) auf LernZeit registriert.
 *   4. `uebernimmOAuthRueckkehr` (aufgerufen vom Deep-Link-Handler) schließt
 *      das Fenster und übergibt die Sitzung an Supabase. Den Rest erledigt
 *      der bestehende onAuthStateChange-Weg — useAuth bleibt unberührt.
 *
 * Voraussetzung in Supabase: `de.lernzeit.app://auth` steht unter
 * Authentication → URL Configuration → Redirect URLs.
 */
import { Capacitor } from '@capacitor/core';
import { toast } from 'sonner';

export const NATIVE_AUTH_REDIRECT = 'de.lernzeit.app://auth';

export function istNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Eigener Client nur für diesen Weg, mit PKCE (30.12.2026): Der Rücksprung trägt nur einen Einmal-Code, der ohne den
 * hier gemerkten Prüfwert wertlos ist. Vorher standen die Zugangsdaten selbst in `de.lernzeit.app://auth#…`; eine
 * fremde App, die dasselbe Schema anmeldet, hätte sie mitlesen können, und jede Webseite konnte die App über so einen
 * Link in ein fremdes Konto umschalten. Der Haupt-Client bleibt ohne PKCE: Links aus E-Mails öffnen Eltern oft auf
 * einem anderen Gerät.
 */
async function anmeldeClient() {
  const [{ createClient }, { SUPABASE_PROJECT_URL, SUPABASE_ANON_KEY }] = await Promise.all([
    import('@supabase/supabase-js'),
    import('@/integrations/supabase/client'),
  ]);
  return createClient(SUPABASE_PROJECT_URL, SUPABASE_ANON_KEY, {
    auth: {
      flowType: 'pkce',
      storageKey: 'lernzeit-oauth',
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (name) => localStorage.getItem(name),
        // Nur den Prüfwert behalten (auch falls Android die App währenddessen beendet), nie die Sitzung
        setItem: (name, wert) => { if (name.endsWith('-code-verifier')) localStorage.setItem(name, wert); },
        removeItem: (name) => localStorage.removeItem(name),
      },
    },
  });
}

/**
 * Startet die Anmeldung im Browserfenster der App. Kehrt zurück, sobald das
 * Fenster offen ist. `beimSchliessen` läuft, wenn das Fenster zugeht — auch
 * wenn der Nutzer abbricht —, damit der Anmeldebildschirm nicht im
 * Ladezustand hängen bleibt.
 */
export async function oauthImAppBrowser(
  provider: 'google' | 'apple',
  queryParams?: Record<string, string>,
  beimSchliessen?: () => void,
): Promise<void> {
  const { data, error } = await (await anmeldeClient()).auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: NATIVE_AUTH_REDIRECT,
      skipBrowserRedirect: true,
      queryParams,
    },
  });
  if (error) throw error;
  if (!data?.url) throw new Error('Keine Anmeldeadresse erhalten.');

  const { Browser } = await import('@capacitor/browser');
  if (beimSchliessen) {
    const handle = await Browser.addListener('browserFinished', () => {
      try { void handle.remove(); } catch { /* ignore */ }
      beimSchliessen();
    });
  }
  await Browser.open({ url: data.url, presentationStyle: 'popover' });
}

/** Parameter aus Fragment und Query eines Rücksprungs, Fragment gewinnt. */
function parameter(rawUrl: string): URLSearchParams {
  const ohneFragment = rawUrl.split('#')[0];
  const fragment = rawUrl.includes('#') ? rawUrl.slice(rawUrl.indexOf('#') + 1) : '';
  const query = ohneFragment.includes('?') ? ohneFragment.slice(ohneFragment.indexOf('?') + 1) : '';
  const p = new URLSearchParams(query);
  new URLSearchParams(fragment).forEach((wert, name) => p.set(name, wert));
  return p;
}

/**
 * Nimmt den Rücksprung nach der Anmeldung entgegen. Gibt `false` zurück,
 * wenn die Adresse kein Anmelde-Rücksprung ist — dann behandelt der
 * Deep-Link-Handler sie wie bisher. Zugangsdaten in der Adresse nimmt sie
 * nicht an, nur den Code einer hier begonnenen Anmeldung.
 */
export async function uebernimmOAuthRueckkehr(rawUrl: string): Promise<boolean> {
  if (!rawUrl?.toLowerCase().startsWith(NATIVE_AUTH_REDIRECT)) return false;

  try {
    const { Browser } = await import('@capacitor/browser');
    await Browser.close();
  } catch { /* Fenster war schon zu */ }

  const p = parameter(rawUrl);
  const fehler = p.get('error_description') || p.get('error');
  if (fehler) {
    toast.error('Anmeldung nicht abgeschlossen', { description: fehler.replace(/\+/g, ' ') });
    return true;
  }

  try {
    const code = p.get('code');
    if (!code) throw new Error('Der Rücksprung enthielt keine Anmeldedaten.');
    const { data, error } = await (await anmeldeClient()).auth.exchangeCodeForSession(code);
    if (error) throw error;
    const { supabase } = await import('@/lib/supabase');
    const { error: sitzungFehler } = await supabase.auth.setSession(data.session);
    if (sitzungFehler) throw sitzungFehler;
  } catch (err) {
    console.error('[nativeOAuth] Sitzung nicht übernommen:', err);
    toast.error('Anmeldung nicht abgeschlossen', {
      description: err instanceof Error ? err.message : 'Bitte noch einmal versuchen.',
    });
  }
  return true;
}
