/**
 * Wie viel löst ein Kind zuletzt richtig, und bekommt es deshalb mehr Stoff aus der Vorklasse?
 *
 * Diese Datei gibt es zweimal, wortgleich: supabase/functions/_shared/lernquote.ts und src/lib/lernquote.ts.
 * Der Server wählt damit den Stoff (school-year.ts), die Lernanalyse der Eltern sagt es mit demselben Maß.
 */

/** So viele der jüngsten Aufgaben zählen; unter dem Mindestwert gibt es keine Aussage. */
export const QUOTE_FENSTER = 30;
export const QUOTE_MINDESTENS = 15;
/** Ab dieser Quote gilt wieder der normale Anteil nach Schuljahr. */
export const QUOTE_SICHER = 0.75;

export interface RundenErgebnis {
  correct_answers: number | null;
  total_questions: number | null;
}

/** Anteil richtiger Antworten (0 bis 1) in den jüngsten Runden eines Fachs, neueste zuerst. null = zu wenige Aufgaben. */
export function lernquote(rundenNeuesteZuerst: RundenErgebnis[]): number | null {
  let richtig = 0;
  let gesamt = 0;
  for (const runde of rundenNeuesteZuerst) {
    if (gesamt >= QUOTE_FENSTER) break;
    richtig += runde.correct_answers ?? 0;
    gesamt += runde.total_questions ?? 0;
  }
  return gesamt >= QUOTE_MINDESTENS ? richtig / gesamt : null;
}

/** Bekommt das Kind gerade mehr Stoff aus der Vorklasse, als das Schuljahr vorsieht? */
export function uebtVorklasse(quote: number | null): boolean {
  return quote !== null && quote < QUOTE_SICHER;
}
