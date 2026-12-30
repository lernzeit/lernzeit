/**
 * Universal/App Link handler for Capacitor native shell.
 * Captures incoming https://lernzeit.app/?ref=CODE URLs and:
 *  1. Persists ?ref=CODE in localStorage (same key as main.tsx) so AuthForm
 *     and the post-OAuth referral linker pick it up.
 *  2. Navigates the in-app router to the matching path so the user lands
 *     on the correct screen instead of the cold-start home.
 */
export async function initDeepLinkHandler() {
  try {
    const Capacitor = (window as any)?.Capacitor;
    if (!Capacitor?.isNativePlatform?.()) return;

    const { App } = await import('@capacitor/app');

    const handleUrl = (rawUrl: string) => {
      try {
        const url = new URL(rawUrl);
        const ref = url.searchParams.get('ref');
        if (ref && /^[A-Z0-9]{4,12}$/i.test(ref)) {
          localStorage.setItem(
            'lernzeit_referral_code',
            JSON.stringify({ code: ref.toUpperCase(), expires: Date.now() + 30 * 86400000 })
          );
        }
        const target = `${url.pathname || '/'}${url.search || ''}${url.hash || ''}`;
        if (target && target !== window.location.pathname + window.location.search + window.location.hash) {
          window.history.pushState({}, '', target);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
      } catch (err) {
        console.warn('[deepLink] Failed to parse URL:', rawUrl, err);
      }
    };

    // Rücksprung nach „Mit Google anmelden" (de.lernzeit.app://auth) zuerst:
    // Er trägt Anmeldedaten und ist keine Seite, zu der navigiert wird.
    // Siehe services/nativeOAuth.ts.
    const { uebernimmOAuthRueckkehr } = await import('./nativeOAuth');
    const { PASSWORT_SEITE, merkePasswortLink, passwortLinkDaten } = await import('@/lib/passwortLink');

    // Link aus „Passwort vergessen?“, den iOS/Android direkt in der App öffnet: anmelden, dann Formular
    const uebernimmPasswortLink = async (rawUrl: string): Promise<boolean> => {
      // Supabase leitet immer auf lernzeit.app; über das eigene Schema kommt so ein Link nur von Fremden
      if (!/^https:\/\/(www\.)?lernzeit\.app\//i.test(rawUrl)) return false;
      const daten = passwortLinkDaten(rawUrl);
      if (!daten) return false;
      const { supabase } = await import('@/lib/supabase');
      const { error } = await supabase.auth.setSession({ access_token: daten.accessToken, refresh_token: daten.refreshToken });
      if (error) console.warn('[deepLink] Passwort-Link nicht übernommen:', error.message);
      else merkePasswortLink();
      return true;
    };
    const verarbeite = async (rawUrl: string) => {
      if (await uebernimmOAuthRueckkehr(rawUrl)) return;
      if (await uebernimmPasswortLink(rawUrl)) {
        window.history.pushState({}, '', PASSWORT_SEITE);
        window.dispatchEvent(new PopStateEvent('popstate'));
        return;
      }
      handleUrl(rawUrl);
    };

    App.addListener('appUrlOpen', (event: { url: string }) => {
      if (event?.url) void verarbeite(event.url);
    });

    // Handle cold start launch URL
    try {
      const launch = await App.getLaunchUrl();
      if (launch?.url) await verarbeite(launch.url);
    } catch { /* ignore */ }
  } catch (err) {
    console.warn('[deepLink] init failed:', err);
  }
}