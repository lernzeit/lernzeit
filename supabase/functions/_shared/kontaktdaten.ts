/**
 * Schutz des gemeinsamen Fragenvorrats (29.12.2026).
 *
 * `ai_question_cache` und die Prompt-Regeln wirken fuer ALLE Kinder. Ein Teil der Texte, aus denen die KI Fragen macht,
 * kommt aber aus der App (gestellte Fragen, Lernplan-Themen, Meldungen) und damit von jedem, der ein Konto hat. Wer dort
 * eine Anweisung an die KI versteckt, konnte einen Link oder eine Telefonnummer vor andere Kinder bringen.
 *
 * Gegen den Bestand geprueft (10.295 Fragen, 29.12.2026): kein Treffer, also auch kein Fehlalarm.
 */

const MUSTER: RegExp[] = [
  // Internetadressen, auch ohne http
  /(?:https?:\/\/|www\.)\S/i,
  /(?<![\p{L}\p{N}-])[\p{L}\p{N}-]{2,}\.(?:de|com|net|org|info|app|io|me|eu|at|ch|tv|gg|ru|cc|link|xyz|shop|online|site|store|club|live|to|ly|biz)(?![\p{L}\p{N}])/iu,
  // E-Mail-Adressen und @Namen
  /[^\s@]+@[^\s@]+\.[a-z]{2,}/i,
  /(?:^|[\s(:"'])@[a-z0-9_.]{3,}/i,
  // Telefonnummern: +49 …, 0049 …, 0170 1234567 – nicht 0,0000001
  /(?:\+\d{1,3}|(?<![\d.,])00\d{1,3}|(?<![\d.,])0\d{2,5})[\s/-]*\d(?:[\s/-]*\d){5,}/,
  // Dienste, über die man jemanden anschreibt
  /(?<!\p{L})(?:whats ?app|telegram|snapchat|instagram|insta|tiktok|discord|facebook|youtube|onlyfans|threema)(?!\p{L})/iu,
];

/** Steht irgendwo ein Link, eine Adresse, eine Telefonnummer oder ein Kontakt-Dienst? Nimmt Texte und JSON-Werte. */
export function hatKontaktdaten(...werte: unknown[]): boolean {
  return werte.some((wert) => {
    if (wert === null || wert === undefined) return false;
    const text = typeof wert === 'string' ? wert : JSON.stringify(wert);
    return MUSTER.some((m) => m.test(text));
  });
}

/**
 * Nutzertext als EINE Zeile fuer einen Prompt: ohne Umbrueche und ohne die Zeichen, mit denen er aus `- "…"` oder
 * `<<< … >>>` ausbrechen koennte, und hoechstens `max` Zeichen lang.
 */
export function promptZeile(text: unknown, max: number): string {
  if (typeof text !== 'string') return '';
  return text
    .replace(/["„“”]/g, "'")
    .replace(/<{2,}|>{2,}|`{2,}/g, ' ')
    // deno-lint-ignore no-control-regex
    .replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029\s]+/g, ' ')
    .trim()
    .slice(0, max);
}

/**
 * Nutzertext für eine E-Mail an eine eingetippte Adresse: Der Inhalt bleibt, Links sind nicht mehr anklickbar
 * („beispiel. de“). Sonst ließe sich über ein Formular unter unserem Absender ein Betrugslink an Fremde schicken.
 */
export const ohneLinks = (text: string): string =>
  text.replace(/:(?=\/\/)|(?<=[\p{L}\p{N}-])[.@](?=\p{L})/gu, '$& ');
