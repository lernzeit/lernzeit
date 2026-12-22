/**
 * Französisch: Sonderzeichen in Antworten und Aufgaben (22.12.2026).
 *
 * Diese Datei gibt es zweimal, wortgleich: supabase/functions/_shared/franzoesisch.ts und src/lib/franzoesisch.ts.
 * `npm run test:edge` bricht ab, wenn sie sich unterscheiden.
 *
 * Regel für getippte Antworten (so korrigiert auch eine Lehrkraft):
 * - Schreibvarianten derselben Zeichen zählen gleich: l’ami = l'ami, œ = oe, „é“ als ein oder zwei Zeichen.
 * - Fehlt nur ein Akzent (ecole statt école), ist die Antwort richtig, mit Hinweis auf die Schreibweise.
 * - Entscheidet der Akzent über Wort oder Form (a/à, ou/où, parle/parlé) oder fragt die Aufgabe danach, ist sie falsch.
 */

export type AkzentVergleich = 'gleich' | 'akzent' | 'akzent-falsch' | 'anders';

/** Zeichen, die auf einer deutschen Tastatur fehlen, in der Reihenfolge der Tasten in der App. */
export const FRANZOESISCHE_ZEICHEN = ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'î', 'ï', 'ô', 'ù', 'û', 'œ', "'"] as const;

/** Gleiche Zeichen gleich schreiben (Akzente zusammengesetzt, gerader Apostroph, normale Leerzeichen). */
export function vereinheitliche(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\u2018\u2019\u02BC\u00B4\u0060\u2032\uFF07]/g, "'")
    .replace(/[\u00A0\u202F\u2009]/g, ' ');
}

function grundform(text: string): string {
  const s = vereinheitliche(text)
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/\s*'\s*/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^[«»„“”"\s]+|[«»„“”"\s]+$/g, '')
    .trim();
  return s.replace(/\s*[.!?…]+$/, '') || s;
}

export function ohneAkzente(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const akzentZahl = (text: string) => (text.normalize('NFD').match(/[\u0300-\u036f]/g) ?? []).length;

/** Wörter, die es mit und ohne Akzent gibt, mit verschiedener Bedeutung (a/à, la/là, sur/sûr …). */
const BEDEUTUNG = new Set(['a', 'la', 'ou', 'des', 'du', 'sur', 'mur', 'notre', 'votre', 'tache', 'jeune']);

/** Die Aufgabe dreht sich selbst um Akzente oder die Schreibweise. */
export function fragtNachAkzent(aufgabe: string): boolean {
  return /(akzent|accent|c[ée]dille|tr[ée]ma|zirkumflex|circonflexe|schreibweise|schreibt man|buchstabier|sonderzeichen)/i
    .test(aufgabe.normalize('NFC'));
}

/** Lücke mit einem -er-Verb in Klammern: Dort unterscheidet das é die Form (parle/parlé). */
const VERB_AUF_ER = /\((?:s'|se )?\p{L}+er\)/iu;

function akzentEntscheidet(a: string, b: string, verbform: boolean): boolean {
  const wa = a.split(/[\s',;|-]+/);
  const wb = b.split(/[\s',;|-]+/);
  return wa.some((x, i) => {
    const y = wb[i] ?? '';
    if (x === y) return false;
    if (BEDEUTUNG.has(ohneAkzente(x))) return true;
    // Nur das é am Ende fehlt oder ist zu viel, sonst stimmt jeder Akzent
    const stamm = (w: string) => w.replace(/[eé](s?)$/, 'e$1');
    return verbform && stamm(x) === stamm(y);
  });
}

/** Getippte Antwort mit der Lösung vergleichen. `aufgabe` = Fragetext samt Lückensatz. */
export function vergleicheFranzoesisch(antwort: string, loesung: string, aufgabe = ''): AkzentVergleich {
  const a = grundform(antwort);
  const b = grundform(loesung);
  if (a === b) return 'gleich';
  if (!a || !b || ohneAkzente(a) !== ohneAkzente(b)) return 'anders';
  if (fragtNachAkzent(aufgabe) || akzentEntscheidet(a, b, VERB_AUF_ER.test(vereinheitliche(aufgabe)))) return 'akzent-falsch';
  return 'akzent';
}

/** Schreibweise zeigen? Nicht, wenn das Kind mehr Akzente gesetzt hat als die hinterlegte Lösung. */
export function zeigtSchreibweise(antwort: string, loesung: string): boolean {
  return akzentZahl(loesung) >= akzentZahl(antwort);
}

/** Kaputte Kodierung: Ersatzzeichen oder „Ã©“ statt „é“. */
export function hatZeichensalat(text: string): boolean {
  return /\uFFFD|Ã[\u0080-\u00BF]|â€|Å[\u0092\u0093“”]/.test(text);
}

/** Häufige Wörter, die es ohne Akzent im Französischen (und im Deutschen) nicht gibt. */
const OHNE_AKZENT_FALSCH =
  /(?<!\p{L})(etre|etes|etais|etait|etaient|ecole|ecoles|ecouter|ecrire|eleve|eleves|etudiante?s?|etudier|francaise?s?|garcons?|lecons?|tres|freres?|meres?|peres?|apres|deja|voila|fevrier|aout|decembre|preferer|repeter|numero|telephone|bientot|cafe au lait)(?!\p{L})/iu;

/** Französischer Text, in dem die KI Akzente weggelassen hat. Aufgaben über Akzente dürfen das (falsche Auswahl). */
export function fehlenAkzente(text: string): boolean {
  return !fragtNachAkzent(text) && OHNE_AKZENT_FALSCH.test(text.normalize('NFC'));
}
