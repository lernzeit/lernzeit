import type { PreloadedQuestion } from '@/hooks/useQuestionPreloader';
import { DEMO_DEUTSCH } from '@/data/demoDeutsch';
import { DEMO_MATHE } from '@/data/demoMathe';

/**
 * Aufgaben der Proberunde vor der Registrierung (02.01.2027, Website und Apps): fest eingebaut, ohne KI und ohne Netz.
 * Jede Klasse hat in Mathe und Deutsch mindestens zwölf eigene Aufgaben, nie die einer anderen Klasse.
 *
 * Ohne Konto prüft niemand nach (validate-answer braucht ein Netz). Getippt wird deshalb nur, was genau eine richtige
 * Schreibweise hat, alles andere ist eine Auswahl. `npm run test:proberunde` rechnet jede Mathe-Aufgabe nach.
 */
export type DemoFach = 'math' | 'german';
export type DemoStufe = 'easy' | 'medium' | 'hard';

export interface DemoAufgabe {
  text: string;
  /** Wortlaut der Lösung, bei Auswahl genau eine der Optionen */
  loesung: string;
  /** Getippt zählt auch das, z. B. „ich ging“ statt „ging“ */
  auch?: string[];
  optionen?: string[];
  stufe: DemoStufe;
}

const VORRAT: Record<DemoFach, Record<number, DemoAufgabe[]>> = { math: DEMO_MATHE, german: DEMO_DEUTSCH };
const STUFEN: DemoStufe[] = ['easy', 'medium', 'hard'];

const mischen = <T,>(liste: readonly T[]): T[] => {
  const kopie = [...liste];
  for (let i = kopie.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
  }
  return kopie;
};

export const demoVorrat = (klasse: number, fach: string): DemoAufgabe[] => VORRAT[fach as DemoFach]?.[klasse] ?? [];

/** In dieser Sitzung schon gezeigt: Eine zweite Runde bringt zuerst neue Aufgaben. */
const gezeigt = new Set<string>();

/** Eine Runde: zufällig gewählt, nie doppelt, Leichtes zuerst. */
export function getDemoQuestions(klasse: number, fach: string, anzahl: number): PreloadedQuestion[] {
  const vorrat = mischen(demoVorrat(klasse, fach));
  const schluessel = (a: DemoAufgabe) => `${klasse}:${fach}:${a.text}`;
  const runde = [...vorrat.filter((a) => !gezeigt.has(schluessel(a))), ...vorrat.filter((a) => gezeigt.has(schluessel(a)))]
    .slice(0, anzahl)
    .sort((a, b) => STUFEN.indexOf(a.stufe) - STUFEN.indexOf(b.stufe));
  runde.forEach((a) => gezeigt.add(schluessel(a)));

  return runde.map((a, i) => ({
    id: `demo-${klasse}-${fach}-${i}-${Date.now()}`,
    grade: klasse,
    subject: fach,
    difficulty: a.stufe,
    questionText: a.text,
    questionType: a.optionen ? 'MULTIPLE_CHOICE' : 'FREETEXT',
    correctAnswer: a.auch ? { value: a.loesung, alternatives: a.auch } : a.loesung,
    options: a.optionen ? mischen(a.optionen) : undefined,
    createdAt: new Date().toISOString(),
  })) as PreloadedQuestion[];
}

/** Alle Fragetexte der Proberunde, zum Aufräumen im Speicher nach der Anmeldung. */
export const getAllDemoQuestionTexts = (): Set<string> =>
  new Set(Object.values(VORRAT).flatMap((klassen) => Object.values(klassen).flat().map((a) => a.text)));
