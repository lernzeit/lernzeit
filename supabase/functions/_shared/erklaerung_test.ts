import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { leseErklaerung } from './erklaerung.ts';

Deno.test('vollständige Antwort, auch im Code-Block', () => {
  const soll = { verdict: 'stated_correct', loesung: '12', text: 'Du rechnest 3 mal 4.' };
  const json = '{"verdict":"stated_correct","verifiedCorrectAnswer":12,"explanation":" Du rechnest 3 mal 4. "}';
  assertEquals(leseErklaerung(json), soll);
  assertEquals(leseErklaerung('```json\n' + json + '\n```'), soll);
});

Deno.test('reiner Text bleibt lesbar', () => {
  assertEquals(leseErklaerung('Das ist ein Nomen.'), { verdict: null, loesung: null, text: 'Das ist ein Nomen.' });
});

Deno.test('nie rohes JSON zeigen', () => {
  assertEquals(leseErklaerung('{"verdict":"user_correct"}'), { verdict: 'user_correct', loesung: null, text: null });
  assertEquals(leseErklaerung('{"verdict": "stated_correct", "verifiedCorrectAnswer": "8", "expl').text, null);
  assertEquals(leseErklaerung('[1,2]').text, null);
  assertEquals(leseErklaerung('null').text, null);
});

Deno.test('abgeschnittene Erklärung: nur ganze Sätze', () => {
  assertEquals(
    leseErklaerung('{"verdict":"stated_correct","explanation":"Der Hund heißt \\"Bello\\". Er ist ein No'),
    { verdict: 'stated_correct', loesung: null, text: 'Der Hund heißt "Bello".' },
  );
  assertEquals(leseErklaerung('{"explanation":"Ohne Satzende abgebro').text, null);
});

Deno.test('unbekanntes Urteil zählt nicht', () => {
  assertEquals(leseErklaerung('{"verdict":"alles gut","explanation":"Ja."}').verdict, null);
});
