/** Konto wurde eben vom Kinder- zum Elternkonto: Das Eltern-Dashboard zeigt dann einmal den Hinweis zur Nachfrage. */
const schluessel = (kontoId: string) => `lernzeit_rolle_korrigiert_${kontoId}`;

export function merkeRolleKorrigiert(kontoId: string): void {
  try { localStorage.setItem(schluessel(kontoId), '1'); } catch { /* ohne Speicher kein Hinweis und damit auch keine Nachfrage */ }
}
export function rolleKorrigiert(kontoId: string): boolean {
  try { return localStorage.getItem(schluessel(kontoId)) === '1'; } catch { return false; }
}
export function vergissRolleKorrigiert(kontoId: string): void {
  try { localStorage.removeItem(schluessel(kontoId)); } catch { /* egal */ }
}
