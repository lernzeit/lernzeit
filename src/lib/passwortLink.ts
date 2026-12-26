/**
 * Link aus „Passwort vergessen?“ (26.12.2026).
 *
 * Zwei Fehler führten dazu, dass niemand ein neues Passwort vergeben konnte:
 *  1. In der App ist `window.location.origin` `capacitor://localhost` (Android `https://localhost`).
 *     Das steht nicht auf Supabases Liste, der Link führte auf die Startseite: angemeldet, kein Formular.
 *  2. Supabase liest die Zugangsdaten aus der Adresse und löscht sie, bevor die nachgeladene
 *     Seite /reset-password sie sieht: „Ungültiger Link“.
 * Deshalb wird der Link gemerkt, bevor der Supabase-Client startet (main.tsx, deepLinkHandler).
 */
export const PASSWORT_SEITE = '/reset-password';
export const PASSWORT_LINK_ZIEL = `https://lernzeit.app${PASSWORT_SEITE}`;

const MERKER = 'lernzeit_passwort_link';
const GUELTIG_MS = 60 * 60 * 1000;
let gemerktUm = 0;

/** Zugangsdaten aus dem Fragment eines Passwort-Links, sonst null. */
export function passwortLinkDaten(url: string): { accessToken: string; refreshToken: string } | null {
  const p = new URLSearchParams(url.includes('#') ? url.slice(url.indexOf('#') + 1) : '');
  const accessToken = p.get('access_token');
  const refreshToken = p.get('refresh_token');
  if (p.get('type') !== 'recovery' || !accessToken || !refreshToken) return null;
  return { accessToken, refreshToken };
}

export function merkePasswortLink(jetzt = Date.now()): void {
  gemerktUm = jetzt;
  try { sessionStorage.setItem(MERKER, String(jetzt)); } catch { /* bleibt im Speicher */ }
}

export function passwortLinkOffen(jetzt = Date.now()): boolean {
  let um = gemerktUm;
  try { um = Math.max(um, Number(sessionStorage.getItem(MERKER)) || 0); } catch { /* egal */ }
  return um > 0 && jetzt - um < GUELTIG_MS;
}

export function vergissPasswortLink(): void {
  gemerktUm = 0;
  try { sessionStorage.removeItem(MERKER); } catch { /* egal */ }
}
