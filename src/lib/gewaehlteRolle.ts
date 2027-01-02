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

/**
 * Vor der Weiterleitung aufrufen. Ohne Wahl (Reiter „Anmelden“) wird eine alte verworfen. `klasse` nur, wenn das Kind sie
 * selbst gewählt hat (Proberunde oder Formular), nie der Anfangswert des Formulars.
 */
export function merkeRolle(rolle: Rolle | null, klasse: number | null = null, jetzt = Date.now()): void {
  try {
    if (rolle) localStorage.setItem(SCHLUESSEL, JSON.stringify({ rolle, ...(rolle === 'child' && klasse ? { klasse } : {}), bis: jetzt + GUELTIG_MS }));
    else localStorage.removeItem(SCHLUESSEL);
  } catch { /* ohne Speicher wird neu gefragt */ }
}

export function gemerkteWahl(jetzt = Date.now()): { rolle: Rolle; klasse: number | null } | null {
  try {
    const roh = localStorage.getItem(SCHLUESSEL);
    if (!roh) return null;
    const wert = JSON.parse(roh) as { rolle?: unknown; klasse?: unknown; bis?: unknown } | null;
    const gueltig = typeof wert?.bis === 'number' && wert.bis > jetzt && wert.bis <= jetzt + GUELTIG_MS;
    if (gueltig && (wert.rolle === 'parent' || wert.rolle === 'child')) {
      const k = wert.klasse;
      const klasse = wert.rolle === 'child' && typeof k === 'number' && Number.isInteger(k) && k >= 1 && k <= 10 ? k : null;
      return { rolle: wert.rolle, klasse };
    }
    localStorage.removeItem(SCHLUESSEL);
  } catch { /* kaputter Eintrag zählt nicht */ }
  return null;
}
