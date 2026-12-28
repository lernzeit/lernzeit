import { vereinheitliche, vergleicheFranzoesisch, type AkzentVergleich } from '@/lib/franzoesisch';
import { vereinheitlicheAntwort } from '@/lib/meldungen';

/** „31,4“ und „31.4“ */
const DEZIMAL = /^-?\d+[.,]\d+$/;
const einfach = (text: string) => vereinheitlicheAntwort(vereinheitliche(text));

/**
 * Getippte Antwort mit der Lösung vergleichen. In allen Fächern zählen Schreibvarianten desselben Zeichens gleich
 * (’ und ', „é“ aus einem oder zwei Zeichen, − und -, „2 x“ und „2x“); in Französisch gelten dazu die Akzent-Regeln aus `franzoesisch.ts`.
 */
export function vergleicheAntwort(antwort: string, loesung: string, fach: string | undefined, aufgabe = ''): AkzentVergleich {
  const [a, b] = [einfach(antwort), einfach(loesung)];
  if (a === b || (DEZIMAL.test(a) && a.replace(',', '.') === b.replace(',', '.'))) return 'gleich';
  return fach === 'french' ? vergleicheFranzoesisch(antwort, loesung, aufgabe) : 'anders';
}

export const antwortZaehlt = (v: AkzentVergleich) => v === 'gleich' || v === 'akzent';

/** Gleiche Zahl trotz Zusatz („10 Murmeln“ und „10“). Das Vorzeichen zählt, auch als typografisches Minus. */
export function zahlenGleich(antwort: string, loesung: string): boolean {
  const zahl = (s: string) => vereinheitlicheAntwort(s).replace(/[^\d.,-]/g, '').replace(',', '.');
  const a = zahl(antwort);
  return a !== '' && a === zahl(loesung);
}
