import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { lernquote, uebtVorklasse } from './lernquote.ts';
import {
  angepassteSchwierigkeit,
  effectiveGrade,
  previousGradeShare,
  schoolYearHint,
  schoolYearMonth,
  vorklassenAnteil,
} from './school-year.ts';

const am = (jahr: number, monat1bis12: number, tag = 15) => new Date(jahr, monat1bis12 - 1, tag);

Deno.test('Schuljahr beginnt im August', () => {
  assertEquals(schoolYearMonth(am(2026, 8)), 0);
  assertEquals(schoolYearMonth(am(2026, 9)), 1);
  assertEquals(schoolYearMonth(am(2026, 12)), 4);
  assertEquals(schoolYearMonth(am(2027, 1)), 5);
  assertEquals(schoolYearMonth(am(2027, 7)), 11);
});

Deno.test('Anteil der Vorklasse faellt im Jahresverlauf', () => {
  assertEquals(previousGradeShare(am(2026, 8)), 0.7);
  assertEquals(previousGradeShare(am(2026, 9)), 0.7);
  assertEquals(previousGradeShare(am(2026, 10)), 0.5);
  assertEquals(previousGradeShare(am(2026, 12)), 0.3);
  assertEquals(previousGradeShare(am(2027, 2)), 0.15);
  assertEquals(previousGradeShare(am(2027, 7)), 0.15);
});

Deno.test('Anteil sinkt monoton — nie wird es im Jahresverlauf wieder leichter', () => {
  let vorher = 1;
  for (let m = 8; m < 8 + 12; m++) {
    const datum = am(2026 + (m > 12 ? 1 : 0), ((m - 1) % 12) + 1);
    const anteil = previousGradeShare(datum);
    assert(anteil <= vorher, `Monat ${m}: ${anteil} > ${vorher}`);
    vorher = anteil;
  }
});

Deno.test('Im September ueberwiegt die vorige Klassenstufe', () => {
  // Wuerfel unter dem Anteil -> Vorklasse, darueber -> eigene Klasse.
  assertEquals(effectiveGrade(7, am(2026, 9), 0.0), 6);
  assertEquals(effectiveGrade(7, am(2026, 9), 0.69), 6);
  assertEquals(effectiveGrade(7, am(2026, 9), 0.7), 7);
  assertEquals(effectiveGrade(7, am(2026, 9), 0.99), 7);
});

Deno.test('Im Fruehjahr ueberwiegt die eigene Klassenstufe', () => {
  assertEquals(effectiveGrade(7, am(2027, 3), 0.14), 6);
  assertEquals(effectiveGrade(7, am(2027, 3), 0.15), 7);
  assertEquals(effectiveGrade(7, am(2027, 3), 0.9), 7);
});

Deno.test('Klasse 1 hat keine Vorstufe', () => {
  assertEquals(effectiveGrade(1, am(2026, 9), 0.0), 1);
  assertEquals(effectiveGrade(1, am(2026, 9), 0.99), 1);
});

Deno.test('Die Klassenstufe faellt nie unter 1 und nie ueber die eigene', () => {
  for (let grade = 1; grade <= 10; grade++) {
    for (const roll of [0, 0.3, 0.5, 0.71, 0.99]) {
      for (const monat of [8, 10, 12, 3, 7]) {
        const g = effectiveGrade(grade, am(2026, monat), roll);
        assert(g >= 1, `unter 1 bei Klasse ${grade}`);
        assert(g <= grade, `ueber die eigene Klasse ${grade}: ${g}`);
        assert(g >= grade - 1, `mehr als eine Stufe herunter bei ${grade}: ${g}`);
      }
    }
  }
});

Deno.test('Unsinnige Eingaben ergeben trotzdem eine gueltige Klassenstufe', () => {
  assertEquals(effectiveGrade(0, am(2026, 9), 0), 1);
  assertEquals(effectiveGrade(Number.NaN, am(2026, 9), 0), 1);
});

Deno.test('Lernstands-Hinweis nur im ersten Halbjahr', () => {
  assert(schoolYearHint(7, am(2026, 9)).includes('gerade erst begonnen'));
  assert(schoolYearHint(7, am(2026, 11)).includes('Viertel'));
  assert(schoolYearHint(7, am(2026, 12)).includes('Haelfte'));
  // Ab Februar ist der Jahresstoff weitgehend behandelt — dann kein Hinweis.
  assertEquals(schoolYearHint(7, am(2027, 2)), '');
  assertEquals(schoolYearHint(7, am(2027, 6)), '');
});

Deno.test('Der Hinweis nennt die Klassenstufe und warnt vor spaeten Themen', () => {
  const hinweis = schoolYearHint(7, am(2026, 9));
  assert(hinweis.includes('Klasse 7'));
  assert(hinweis.includes('zweiten Halbjahr'));
});

// Wer oft falsch liegt, bekommt mehr Stoff aus der Vorklasse (02.01.2027).
const fruehjahr = am(2027, 3); // Monatswert 15 %
const herbst = am(2026, 9); // Monatswert 70 %

Deno.test('Vorklasse nach Quote: Grenzen 39, 40, 59, 60, 74 und 75 Prozent', () => {
  assertEquals(vorklassenAnteil(0.39, fruehjahr), 0.85);
  assertEquals(vorklassenAnteil(0.4, fruehjahr), 0.6);
  assertEquals(vorklassenAnteil(0.59, fruehjahr), 0.6);
  assertEquals(vorklassenAnteil(0.6, fruehjahr), 0.4);
  assertEquals(vorklassenAnteil(0.74, fruehjahr), 0.4);
  assertEquals(vorklassenAnteil(0.75, fruehjahr), 0.15);
  assertEquals(vorklassenAnteil(1, fruehjahr), 0.15);
});

Deno.test('Die Quote senkt den Monatswert nie', () => {
  assertEquals(vorklassenAnteil(0.5, herbst), 0.7);
  assertEquals(vorklassenAnteil(0.7, herbst), 0.7);
  assertEquals(vorklassenAnteil(0.39, herbst), 0.85);
});

Deno.test('Zu wenige Aufgaben: es bleibt beim Monatswert', () => {
  const runde = (richtig: number, gesamt = 5) => ({ correct_answers: richtig, total_questions: gesamt });
  assertEquals(lernquote([]), null);
  assertEquals(lernquote([runde(0), runde(0), runde(0, 4)]), null);
  assertEquals(lernquote([runde(0), runde(0), runde(0)]), 0);
  assertEquals(vorklassenAnteil(null, fruehjahr), 0.15);
  assertEquals(uebtVorklasse(null), false);
});

Deno.test('Nur die letzten 30 Aufgaben zaehlen, aeltere nicht', () => {
  const neu = Array.from({ length: 6 }, () => ({ correct_answers: 3, total_questions: 5 }));
  const alt = Array.from({ length: 20 }, () => ({ correct_answers: 0, total_questions: 5 }));
  assertEquals(lernquote([...neu, ...alt]), 0.6);
});

Deno.test('effectiveGrade beachtet die Quote, auch in Klasse 1 und ohne Quote', () => {
  assertEquals(effectiveGrade(7, fruehjahr, 0.59, 0.5), 6);
  assertEquals(effectiveGrade(7, fruehjahr, 0.6, 0.5), 7);
  assertEquals(effectiveGrade(7, fruehjahr, 0.84, 0.2), 6);
  assertEquals(effectiveGrade(7, fruehjahr, 0.59, null), 7);
  assertEquals(effectiveGrade(1, fruehjahr, 0, 0.1), 1);
});

Deno.test('Klasse 1 und das erste Jahr eines Fachs: leichte Aufgaben statt Vorklasse', () => {
  assertEquals(angepassteSchwierigkeit('hard', 1, 1, 0.59), 'easy');
  assertEquals(angepassteSchwierigkeit('hard', 1, 1, 0.6), 'hard');
  assertEquals(angepassteSchwierigkeit('medium', 1, 1, null), 'medium');
  assertEquals(angepassteSchwierigkeit('hard', 3, 3, 0.3), 'easy'); // Englisch beginnt in Klasse 3
  assertEquals(angepassteSchwierigkeit('hard', 4, 3, 0.3), 'hard');
});
