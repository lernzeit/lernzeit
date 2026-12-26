import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { fragenText, planeLauf, vorratsZiel } from './prefill-ziele.ts';

const kurz = (p: { grade: number; subject: string }[]) => p.map((a) => `${a.grade}-${a.subject}`);

Deno.test('Vorproduktion: Ziele je Klasse und Fach', () => {
  assertEquals([vorratsZiel('french', 7), vorratsZiel('french', 8), vorratsZiel('math', 7)], [200, 100, 20]);
});

Deno.test('Vorproduktion: Französisch Klasse 7 zuerst, jeder dritte Platz für fast leere Fächer', () => {
  const plan = planeLauf([
    { grade: 5, subject: 'french', currentCount: 3 },
    { grade: 7, subject: 'french', currentCount: 13 },
    { grade: 9, subject: 'latin', currentCount: 4 },
    { grade: 8, subject: 'biology', currentCount: 0 },
    { grade: 7, subject: 'math', currentCount: 854 },
  ], 6);
  assertEquals(kurz(plan), ['7-french', '7-french', '8-biology', '7-french', '7-french', '8-biology']);
  // Fragetyp und Schwierigkeit laufen weiter, statt je Lauf bei „leicht, Auswahl“ zu beginnen
  assertEquals(plan.filter((a) => a.subject === 'french').map((a) => a.slot), [13, 14, 15, 16]);
});

Deno.test('Vorproduktion: ohne andere Lücken geht der ganze Lauf an Französisch, am Ziel ist Schluss', () => {
  assertEquals(kurz(planeLauf([{ grade: 7, subject: 'french', currentCount: 13 }], 12)).length, 12);
  assertEquals(kurz(planeLauf([
    { grade: 7, subject: 'french', currentCount: 199 },
    { grade: 6, subject: 'french', currentCount: 50 },
    { grade: 10, subject: 'french', currentCount: 49 },
  ], 4)), ['7-french', '10-french', '6-french', '10-french']);
  assertEquals(planeLauf([{ grade: 7, subject: 'french', currentCount: 200 }, { grade: 7, subject: 'math', currentCount: 20 }], 12), []);
  // Ohne Französisch füllt der Lauf die übrigen Fächer ganz normal
  assertEquals(planeLauf([{ grade: 7, subject: 'chemistry', currentCount: 18 }], 12).length, 2);
});

Deno.test('Vorproduktion: gleiche Anweisung mit anderem Satz ist keine Dublette', () => {
  const a = 'Setze die passende Form von « être » ein.';
  assertEquals(fragenText(a, "Nous ___ à l'école.") === fragenText(a, 'Vous ___ en retard.'), false);
  assertEquals(fragenText(a, null), a);
});
