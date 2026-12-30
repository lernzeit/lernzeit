/** Fremden Text (z. B. den Namen eines Kindes) sicher in eine HTML-Mail setzen. */
export function htmlSicher(text: string): string {
  return text.replace(/[&<>"']/g, (z) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z] as string
  ));
}

/** Name fuer Betreff und Text: eine Zeile, keine Adressen, hoechstens 40 Zeichen. */
export function nameFuerMail(name: unknown, ersatz = 'Dein Kind'): string {
  const sauber = (typeof name === 'string' ? name : '')
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\S*(?:https?:|www\.|:\/\/|@)\S*/gi, ' ')
    .replace(/\S+\.[a-z]{2,}(?:\/\S*)?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40)
    .trim();
  return sauber || ersatz;
}
