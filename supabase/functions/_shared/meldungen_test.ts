import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { antwortenGleich, hatKommentar, istFalscheAufgabe, loesungBestaetigt, nachAbgabeGeaendert } from './meldungen.ts';

const zeile = (statedAnswer: string, userAnswer: string, details?: string) => JSON.stringify({ statedAnswer, userAnswer, details });
const auto = (urteil: string) => `Auto-verified: Nutzerantwort "x" war korrekt, System-Antwort "y" wurde als falsch erkannt (verdict=${urteil}).`;

Deno.test('gleiche Antwort: Minuszeichen, Leerzeichen, Groß/klein, Terme, Einheiten', () => {
  for (const [a, b] of [['1200', '1200'], ['\u221230', '-30'], ['\u2013 5', '-5'], ['Das Produkt', ' das  produkt '],
    ['16x', '16 x'], ['2x + 3', '2x+3'], ['5 cm', '5cm'], ['helps,went', 'helps, went']]) {
    assertEquals(antwortenGleich(a, b), true, `${a} / ${b}`);
  }
});

Deno.test('verschiedene Antworten bleiben verschieden', () => {
  for (const [a, b] of [['30', '-30'], ['30', '\u221230'], ['2x', '16x'], ['12000', '1200'], ['3 1/2', '31/2'], ['5 cm', '5 m'],
    ['zusammen schreiben', 'zusammenschreiben'], ['x²', 'x2'], ['', '']]) {
    assertEquals(antwortenGleich(a, b), false, `${a} / ${b}`);
  }
  assertEquals(antwortenGleich('5', undefined), false);
});

Deno.test('Meldung mit gleicher Antwort und Lösung ist keine falsche Aufgabe', () => {
  assertEquals(istFalscheAufgabe('wrong_answer', zeile('1200', '1200', auto('both_correct'))), false);
  assertEquals(istFalscheAufgabe('wrong_answer', zeile('\u221230', '-30')), false);
  assertEquals(istFalscheAufgabe('wrong_answer', { statedAnswer: '9', userAnswer: '9' }), false);
});

Deno.test('Synonym (Urteil: beide richtig) ist keine falsche Aufgabe', () => {
  assertEquals(istFalscheAufgabe('wrong_answer', zeile('antiproportional', 'indirekt proportional', auto('both_correct'))), false);
});

Deno.test('Echte Fehler zählen weiter', () => {
  assertEquals(istFalscheAufgabe('wrong_answer', zeile('158', '20', auto('user_correct'))), true);
  assertEquals(istFalscheAufgabe('wrong_answer', zeile('158', '20', 'Ich habe 20 raus')), true);
  // Nur das Urteil der App zählt, nicht ein Satz des Kindes
  assertEquals(istFalscheAufgabe('wrong_answer', zeile('158', '20', 'verdict=both_correct')), true);
  assertEquals(istFalscheAufgabe('wrong_answer', null), true);
  assertEquals(istFalscheAufgabe('wrong_answer', 'alter freier Text'), true);
  assertEquals(istFalscheAufgabe('other', zeile('158', '20')), false);
});

Deno.test('Erklärung: nur die wörtliche Lösung gilt als nachträglich geändert', () => {
  assertEquals(nachAbgabeGeaendert('1200', '1200'), true);
  assertEquals(nachAbgabeGeaendert('Das Produkt', ' das Produkt'), true);
  assertEquals(nachAbgabeGeaendert('am eating', 'am  eating'), false);
  assertEquals(nachAbgabeGeaendert('antiproportional', 'indirekt proportional'), false);
  assertEquals(nachAbgabeGeaendert('1200', undefined), false);
});

Deno.test('Kommentar eines Menschen erkannt', () => {
  assertEquals(hatKommentar(zeile('5', '5', 'Da fehlt die Einheit')), true);
  assertEquals(hatKommentar(zeile('5', '5', auto('both_correct'))), false);
  assertEquals(hatKommentar(zeile('5', '5')), false);
  assertEquals(loesungBestaetigt(zeile('5', '5', 'Da fehlt die Einheit')), true);
});
