/**
 * Wann zählt eine Meldung „falsche Lösung“ als Fehler der Aufgabe? (28.12.2026)
 *
 * Diese Datei gibt es zweimal, wortgleich: supabase/functions/_shared/meldungen.ts und src/lib/meldungen.ts.
 * `npm run test:edge` bricht ab, wenn sie sich unterscheiden.
 *
 * Befund: Bis App 2.2.0 ließ sich die Antwort ändern, während „Wird geprüft …“ lief. „Erklärung“ bewertete dann die
 * geänderte Antwort und meldete die Aufgabe als falsch, obwohl Antwort und Lösung gleich waren (451 Meldungen seit
 * Oktober 2026). Die Zeilen bleiben gespeichert, zählen aber nirgends mehr als inhaltlich falsche Aufgabe.
 */

/** Schreibvarianten derselben Antwort gleich schreiben: Groß/klein, Minuszeichen, Leerzeichen („2 x“ = „2x“). */
export function vereinheitlicheAntwort(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u2010-\u2015\u2212\uFE63\uFF0D]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/ ?([,;|=+*·×:/()→-]) ?/g, '$1')
    .replace(/(\d) (?=\p{L})/gu, '$1')
    .trim();
}

export function antwortenGleich(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = vereinheitlicheAntwort(a);
  return x !== '' && x === vereinheitlicheAntwort(b);
}

interface Einzelheiten { statedAnswer?: unknown; userAnswer?: unknown; details?: unknown }

/** `question_feedback.feedback_details` ist JSON als Text; ältere Zeilen enthalten auch freien Text. */
function lies(details: unknown): Einzelheiten {
  if (details && typeof details === 'object') return details as Einzelheiten;
  if (typeof details !== 'string') return {};
  try {
    const d = JSON.parse(details);
    return d && typeof d === 'object' ? d : {};
  } catch { return {}; }
}

/** Die Meldung selbst zeigt, dass die Lösung stimmt: gleiche Antwort oder Urteil „beide richtig“ (Synonym). */
export function loesungBestaetigt(details: unknown): boolean {
  const d = lies(details);
  return antwortenGleich(d.statedAnswer, d.userAnswer)
    || (typeof d.details === 'string' && /^Auto-verified\b[\s\S]*\(verdict=both_correct\b/.test(d.details));
}

/** Zählt die Zeile als inhaltlich falsche Aufgabe? */
export function istFalscheAufgabe(feedbackType: string, details: unknown): boolean {
  return feedbackType === 'wrong_answer' && !loesungBestaetigt(details);
}

/** Hat ein Mensch etwas dazugeschrieben? Solche Hinweise bleiben erhalten, auch bei gleicher Antwort. */
export function hatKommentar(details: unknown): boolean {
  const text = lies(details).details;
  return typeof text === 'string' && text.trim() !== '' && !text.startsWith('Auto-verified');
}

/**
 * Nur für `ai-explain`: „Erklärung“ gibt es nur nach einer abgelehnten Antwort. Kommt dort wörtlich die Lösung an, wurde
 * die Antwort nach „Prüfen“ geändert, denn dieselbe Antwort nimmt die App sofort an. Bewusst nur der wörtliche Vergleich
 * der App (Groß/klein, Leerzeichen am Rand): Was sie strenger prüft, darf die KI weiter gutschreiben.
 */
export function nachAbgabeGeaendert(loesung: string, antwort: string | undefined): boolean {
  const glatt = (t: string) => t.trim().toLowerCase();
  return !!antwort && glatt(antwort) !== '' && glatt(antwort) === glatt(loesung);
}
