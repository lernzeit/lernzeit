import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { erinnerungsText } from './anfrage-erinnerung.ts';

Deno.test('Erinnerung: Vorname und Minuten', () => {
  assertEquals(erinnerungsText('Mia', 15).message, 'Mia wartet noch auf deine Antwort: 15 Minuten Bildschirmzeit.');
  assertEquals(erinnerungsText(' Mia  Muster ', 1).message, 'Mia wartet noch auf deine Antwort: 1 Minute Bildschirmzeit.');
});
Deno.test('Erinnerung: ohne Namen', () => {
  assertEquals(erinnerungsText('Dein Kind', 8).message, 'Dein Kind wartet noch auf deine Antwort: 8 Minuten Bildschirmzeit.');
});
