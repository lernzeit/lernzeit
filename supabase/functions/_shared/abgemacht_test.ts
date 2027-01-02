import { assertEquals } from 'https://deno.land/std@0.168.0/testing/asserts.ts';
import { erledigtText } from './abgemacht.ts';

Deno.test('Erledigt-Mitteilung nennt Kind, Aufgabe und Minuten', () => {
  assertEquals(erledigtText('Mia', '20 Minuten lesen', 15), {
    title: '✅ Erledigt: 20 Minuten lesen',
    message: 'Mia hat „20 Minuten lesen“ als erledigt gemeldet und möchte dafür 15 Minuten Bildschirmzeit.',
  });
  assertEquals(erledigtText('Mia', 'Lesen', 1).message.includes('1 Minute Bildschirmzeit'), true);
});
