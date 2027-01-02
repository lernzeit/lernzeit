/**
 * Rolle aus dem Registrierungsformular über die Anmeldung bei Google oder Apple hinweg merken (02.01.2027).
 *
 * Vorher fragte GoogleRoleSelection noch einmal und hatte „Kind, Klasse 1“ vorausgewählt: Eltern landeten in einem
 * Kinderkonto. localStorage statt sessionStorage, weil die Apps und Safari für Google und Apple ein anderes Fenster
 * öffnen können. Gilt eine Stunde, danach wird neu gefragt.
 */
export type Rolle = 'parent' | 'child';

const SCHLUESSEL = 'lernzeit_gewaehlte_rolle';
const GUELTIG_MS = 60 * 60 * 1000;

/** Vor der Weiterleitung aufrufen. Ohne Wahl (Reiter „Anmelden“) wird eine alte verworfen. */
export function merkeRolle(rolle: Rolle | null, jetzt = Date.now()): void {
  try {
    if (rolle) localStorage.setItem(SCHLUESSEL, JSON.stringify({ rolle, bis: jetzt + GUELTIG_MS }));
    else localStorage.removeItem(SCHLUESSEL);
  } catch { /* ohne Speicher wird neu gefragt */ }
}

export function gemerkteRolle(jetzt = Date.now()): Rolle | null {
  try {
    const roh = localStorage.getItem(SCHLUESSEL);
    if (!roh) return null;
    const wert = JSON.parse(roh) as { rolle?: unknown; bis?: unknown } | null;
    const gueltig = typeof wert?.bis === 'number' && wert.bis > jetzt && wert.bis <= jetzt + GUELTIG_MS;
    if (gueltig && (wert.rolle === 'parent' || wert.rolle === 'child')) return wert.rolle;
    localStorage.removeItem(SCHLUESSEL);
  } catch { /* kaputter Eintrag zählt nicht */ }
  return null;
}
