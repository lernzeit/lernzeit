import { createRoot } from 'react-dom/client'
import './index.css'
import { ausschnittKorrekturEinrichten } from './hooks/useTastatur'
import { PASSWORT_SEITE, merkePasswortLink, passwortLinkDaten } from './lib/passwortLink'

// Fuer die Selbstheilung in index.html: Das Hauptskript ist angelaufen.
(window as unknown as { __LERNZEIT_BOOT__?: boolean }).__LERNZEIT_BOOT__ = true;

// Nach einer Veroeffentlichung fehlen die Dateien der alten Fassung. Wer die
// Seite noch offen hat, bekommt beim Nachladen einer Ansicht (lazy import)
// einen Fehler — dann einmal neu laden statt haengen zu bleiben.
window.addEventListener('vite:preloadError', (event) => {
  try {
    const merker = 'lernzeit_nachlade_heilung';
    if (Date.now() - Number(sessionStorage.getItem(merker) || 0) < 60000) return;
    sessionStorage.setItem(merker, String(Date.now()));
    event.preventDefault();
    window.location.reload();
  } catch { /* ignore */ }
});

// iOS: Nach dem Tippen blieb der Ausschnitt manchmal verschoben, die Seite
// liess sich nicht mehr bis oben scrollen (Rueckmeldung 04.10.2026).
ausschnittKorrekturEinrichten();

// Link aus „Passwort vergessen?“: immer zum Formular, auch wenn er auf der Startseite
// landet (aeltere App-Fassungen). Vor dem Supabase-Client, der die Angaben verbraucht.
try {
  if (passwortLinkDaten(window.location.href)) {
    merkePasswortLink();
    if (window.location.pathname !== PASSWORT_SEITE) {
      window.history.replaceState(null, '', `${PASSWORT_SEITE}${window.location.hash}`);
    }
  }
} catch { /* ignore */ }

// Capture ?ref=CODE early and persist in localStorage (30 days)
try {
  const params = new URLSearchParams(window.location.search);
  const ref = params.get('ref');
  if (ref && /^[A-Z0-9]{4,12}$/i.test(ref)) {
    localStorage.setItem(
      'lernzeit_referral_code',
      JSON.stringify({ code: ref.toUpperCase(), expires: Date.now() + 30 * 86400000 })
    );
  }
} catch { /* ignore */ }

// In der App (iOS/Android) laesst sich nichts zoomen — eine App soll sich wie
// eine App verhalten, und Kinder zoomten mit zwei Fingern aus Versehen hinein
// (Rueckmeldung 30.09.2026). Im Browser bleibt Zoomen erlaubt (Barriere-
// freiheit). window.Capacitor setzt die native Huelle vor dem ersten Skript.
try {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) {
    document
      .querySelector('meta[name="viewport"]')
      ?.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');
  }
} catch { /* ignore */ }

declare global {
  interface Window {
    __LERNZEIT_APP_MOUNTED__?: boolean;
  }
}

const BOOT_TIMEOUT_MS = 12000;

const showBootError = (title: string, message: string) => {
  const root = document.getElementById('root');
  if (!root) return;

  // Use DOM API + textContent to prevent XSS from error messages that may contain HTML
  root.replaceChildren();
  const wrapper = document.createElement('div');
  wrapper.setAttribute('style', 'padding:2rem;text-align:center;font-family:sans-serif;min-height:100vh;display:flex;flex-direction:column;justify-content:center;align-items:center;');
  const h2 = document.createElement('h2');
  h2.setAttribute('style', 'margin:0 0 0.75rem 0;');
  h2.textContent = title;
  const p = document.createElement('p');
  p.setAttribute('style', 'color:#666;margin:0 0 1.25rem 0;max-width:28rem;');
  p.textContent = message;
  const btn = document.createElement('button');
  btn.setAttribute('style', 'padding:0.5rem 1.5rem;background:#3b82f6;color:white;border:none;border-radius:8px;font-size:1rem;cursor:pointer;');
  btn.textContent = 'Neu laden';
  btn.addEventListener('click', () => location.reload());
  wrapper.appendChild(h2);
  wrapper.appendChild(p);
  wrapper.appendChild(btn);
  root.appendChild(wrapper);
};

const isAppMounted = () => window.__LERNZEIT_APP_MOUNTED__ === true;

const markAppMounted = () => {
  window.__LERNZEIT_APP_MOUNTED__ = true;
};

// Global error handlers to prevent silent white screens on mobile
window.addEventListener('error', (event) => {
  console.error('🔴 Global error:', event.message, event.filename, event.lineno);
  if (!isAppMounted()) {
    showBootError('Ein Fehler ist aufgetreten', event.message || 'Unbekannter Fehler beim Start');
  }
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('🔴 Unhandled rejection:', event.reason);
  if (!isAppMounted()) {
    const reason = event.reason instanceof Error ? event.reason.message : 'Unbekannter Promise-Fehler';
    showBootError('Ein Fehler ist aufgetreten', reason);
  }
});

// Detect if running inside Capacitor native shell
const isNativePlatform = () => {
  try {
    return typeof (window as any)?.Capacitor?.isNativePlatform === 'function'
      ? (window as any).Capacitor.isNativePlatform()
      : false;
  } catch {
    return false;
  }
};

// Only register service worker on web, NOT on native Capacitor
// Service workers conflict with Capacitor's WebView and can cause white screens
if ('serviceWorker' in navigator && !isNativePlatform() && import.meta.env.PROD) {
  // Vor der Registrierung festhalten, ob schon ein Worker die Seite steuert.
  // Beim ERSTEN Besuch ist das nicht so — dann uebernimmt der neue Worker die
  // Seite (clientsClaim) und loest `controllerchange` aus, obwohl sich nichts
  // aktualisiert hat. Bis zum 25.09.2026 lud die Seite daraufhin neu: Jeder
  // Erstbesucher bekam ein bis drei Sekunden nach dem Laden einen Neustart,
  // und wer gerade die Demo begonnen hatte, stand wieder auf der
  // Startseite. Erstbesucher sind genau die, die eine Anzeige bringt.
  const warSchonGesteuert = !!navigator.serviceWorker.controller;

  const registerSW = () => {
    // A previous PWA version cached Supabase responses for up to one day.
    // Remove that runtime cache explicitly so dynamic question/auth data can
    // never survive a deployment or be replayed by Chrome/PWA.
    if ('caches' in window) {
      window.caches.delete('supabase-cache').catch(() => { /* ignore */ });
      // Alte Runtime-Caches konnten Supabase-Antworten (Fragen!) enthalten.
      window.caches.keys().then((keys) => {
        keys
          .filter((key) => /supabase|api-cache|question/i.test(key))
          .forEach((key) => window.caches.delete(key).catch(() => { /* ignore */ }));
      }).catch(() => { /* ignore */ });
    }

    navigator.serviceWorker.register('/sw.js')
      .then((registration) => {
        console.log('SW registered: ', registration);
        // Force reload when a new SW takes control, so cached routes/bundles
        // (e.g. a missing new page like /konto-loeschen) refresh automatically.
        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          // Erstbesuch: Es gibt keine alte Fassung, die ersetzt werden muesste.
          if (!warSchonGesteuert) return;
          if (refreshing) return;
          refreshing = true;
          window.location.reload();
        });
        registration.addEventListener('updatefound', () => {
          const nw = registration.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              // A new version is ready — activate it immediately.
              nw.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
      })
      .catch((registrationError) => {
        console.log('SW registration failed: ', registrationError);
      });
  };

  if ('requestIdleCallback' in window) {
    (window as any).requestIdleCallback(registerSW, { timeout: 5000 });
  } else {
    setTimeout(registerSW, 3000);
  }
} else if (isNativePlatform()) {
  // Auf Native zusätzlich sämtliche Cache-Storage-Einträge löschen, damit kein
  // veralteter Bundle-/API-Cache im WebView überlebt.
  if ('caches' in window) {
    window.caches.keys().then((keys) => {
      keys.forEach((key) => window.caches.delete(key).catch(() => { /* ignore */ }));
    }).catch(() => { /* ignore */ });
  }
  // Unregister any existing service workers on native to prevent caching issues
  navigator.serviceWorker?.getRegistrations?.().then((registrations) => {
    for (const registration of registrations) {
      registration.unregister();
      console.log('SW unregistered for native platform');
    }
  }).catch(() => { /* ignore */ });
}

// Detect stuck boot (e.g. import/init errors before first render)
window.setTimeout(() => {
  if (!isAppMounted()) {
    console.error('🔴 Boot timeout: app did not mount within expected time');
    showBootError(
      'App startet nicht',
      'Der Start dauert zu lange. Bitte neu laden oder App vollständig schließen und erneut öffnen.'
    );
  }
}, BOOT_TIMEOUT_MS);

const bootstrap = async () => {
  try {
    // On native platforms, init storage BEFORE importing App (which creates supabase client)
    if (isNativePlatform()) {
      const { initNativeStorage } = await import('./services/nativeStorageAdapter');
      await initNativeStorage();
      console.log('✅ Native storage initialized');

      // Wire up Universal/App Link handling (lernzeit.app/?ref=CODE)
      try {
        const { initDeepLinkHandler } = await import('./services/deepLinkHandler');
        await initDeepLinkHandler();
      } catch (e) {
        console.warn('Deep link handler init failed:', e);
      }

      // Initialize RevenueCat (iOS only, no-op elsewhere)
      try {
        const { initRevenueCat } = await import('./services/revenueCat');
        await initRevenueCat();
      } catch (e) {
        console.warn('RevenueCat init failed:', e);
      }
    }

    const { default: App } = await import('./App.tsx');
    const { HelmetProvider } = await import('react-helmet-async');
    const rootEl = document.getElementById('root');

    if (!rootEl) {
      throw new Error('Root element not found');
    }

    createRoot(rootEl).render(
      <HelmetProvider>
        <App />
      </HelmetProvider>
    );
    markAppMounted();
  } catch (err) {
    console.error('🔴 Failed to bootstrap app:', err);
    const errorMessage = err instanceof Error ? err.message : 'Unbekannter Fehler beim Laden der App';
    showBootError('App konnte nicht geladen werden', errorMessage);
  }
};

void bootstrap();
