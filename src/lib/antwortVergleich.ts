import { vereinheitliche, vergleicheFranzoesisch, type AkzentVergleich } from '@/lib/franzoesisch';

const einfach = (text: string) => vereinheitliche(text).toLowerCase().trim();

/**
 * Getippte Antwort mit der Lösung vergleichen. In allen Fächern zählen Schreibvarianten desselben Zeichens gleich
 * (’ und ', „é“ aus einem oder zwei Zeichen); in Französisch gelten dazu die Akzent-Regeln aus `franzoesisch.ts`.
 */
export function vergleicheAntwort(antwort: string, loesung: string, fach: string | undefined, aufgabe = ''): AkzentVergleich {
  if (einfach(antwort) === einfach(loesung)) return 'gleich';
  return fach === 'french' ? vergleicheFranzoesisch(antwort, loesung, aufgabe) : 'anders';
}

export const antwortZaehlt = (v: AkzentVergleich) => v === 'gleich' || v === 'akzent';
