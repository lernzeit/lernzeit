/**
 * Erinnerung an eine liegen gebliebene Bildschirmzeit-Anfrage (send-push, alle 15 Minuten).
 * Wer wann erinnert wird, entscheidet die Datenbank: anfragen_erinnern(), Test scripts/test-anfrage-erinnern.sh.
 */
export function erinnerungsText(kindName: string, minuten: number): { title: string; message: string } {
  const name = kindName.trim();
  // Nur der Vorname; der Ersatz „Dein Kind“ bleibt ganz
  const wer = name === 'Dein Kind' ? name : name.split(/\s+/)[0] || 'Dein Kind';
  return {
    title: '⏳ Anfrage noch offen',
    message: `${wer} wartet noch auf deine Antwort: ${minuten} ${minuten === 1 ? 'Minute' : 'Minuten'} Bildschirmzeit.`,
  };
}
