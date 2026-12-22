import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { buildCheckPrompt, franzoesischAnswerCheck } from './answer-check.ts';
import { fehlenAkzente, hatZeichensalat, vereinheitliche, vergleicheFranzoesisch as v, zeigtSchreibweise } from './franzoesisch.ts';

Deno.test('Französisch: gleiche Zeichen, verschieden geschrieben', () => {
  assertEquals(v('l’ami', "l'ami"), 'gleich');
  assertEquals(v("L' école", "l'école"), 'gleich');
  assertEquals(v('soeur', 'sœur'), 'gleich');
  assertEquals(v('SŒUR', 'sœur'), 'gleich');
  assertEquals(v('e\u0301cole', 'école'), 'gleich'); // é aus zwei Zeichen
  assertEquals(v('Ça va ?', 'ça va\u202F?'), 'gleich');
  assertEquals(v('ça va', 'Ça va ?'), 'gleich');
  assertEquals(v('ÉCOLE', 'école'), 'gleich');
  assertEquals(v(' garçon ', 'garçon'), 'gleich');
});

Deno.test('Französisch: fehlender oder falscher Akzent zählt, mit Hinweis', () => {
  assertEquals(v('ecole', 'école'), 'akzent');
  assertEquals(v('garcon', 'garçon'), 'akzent');
  assertEquals(v('mére', 'mère'), 'akzent');
  assertEquals(v('le cafe', 'le café'), 'akzent');
  assertEquals(v('Noel', 'Noël'), 'akzent');
  assertEquals(zeigtSchreibweise('ecole', 'école'), true);
  assertEquals(zeigtSchreibweise('école', 'ecole'), false); // Lösung selbst ohne Akzent: nicht als richtig zeigen
});

Deno.test('Französisch: Akzent entscheidet über Wort oder Form', () => {
  assertEquals(v('a', 'à'), 'akzent-falsch');
  assertEquals(v('ou', 'où'), 'akzent-falsch');
  assertEquals(v('il va a Paris', 'il va à Paris'), 'akzent-falsch');
  assertEquals(v('parle', 'parlé', "Hier, j'ai ___ (parler) avec Luc."), 'akzent-falsch');
  assertEquals(v('parlé', 'parle', 'Je ___ (parler) français.'), 'akzent-falsch');
  assertEquals(v('prefere', 'préféré', "J'ai ___ (préférer) le cinéma."), 'akzent'); // ohne Akzente getippt, Form stimmt
  assertEquals(v('ecole', 'école', 'Welche Schreibweise ist richtig?'), 'akzent-falsch');
  assertEquals(v('eleve', 'élève', 'Welche Akzente fehlen?'), 'akzent-falsch');
});

Deno.test('Französisch: andere Wörter bleiben anders', () => {
  assertEquals(v('la maison', 'le maison'), 'anders');
  assertEquals(v('parles', 'parle'), 'anders');
  assertEquals(v('', 'été'), 'anders');
});

Deno.test('Französisch: Aufgaben mit kaputten oder fehlenden Zeichen', () => {
  assertEquals(hatZeichensalat('Ã©cole'), true);
  assertEquals(hatZeichensalat('gar\uFFFDon'), true);
  assertEquals(hatZeichensalat("L'œuf, c'est déjà prêt où ? Für Größe Ärger «été»"), false);
  assertEquals(fehlenAkzente('Was heißt „le garcon“ auf Deutsch?'), true);
  assertEquals(fehlenAkzente('Il est tres grand.'), true);
  assertEquals(fehlenAkzente('Was heißt „le garçon“? Der Vater: le père. Je suis très content.'), false);
  assertEquals(fehlenAkzente('Welche Schreibweise ist richtig: ecole oder école?'), false);
  assertEquals(vereinheitliche('j’ai de\u0301ja\u0300'), "j'ai déjà");
});

Deno.test('Französisch: Prüfung auf dem Server', () => {
  assertEquals(franzoesischAnswerCheck('french', 'Schule?', "l'école", 'l’ecole')?.accepted, true);
  assertEquals(franzoesischAnswerCheck('french', "Il ___ (parler) hier: a ___", 'a, parlé', 'a, parle')?.accepted, false);
  assertEquals(franzoesischAnswerCheck('french', 'Schule?', "l'école", 'la maison'), null); // entscheidet das Modell
  assertEquals(franzoesischAnswerCheck('german', 'x', 'über', 'uber'), null);
  assertEquals(buildCheckPrompt('f', 'a', 'b', 7, 'french').includes('parle/parlé'), true);
  assertEquals(buildCheckPrompt('f', 'a', 'b', 7, 'math').includes('Französisch'), false);
});
