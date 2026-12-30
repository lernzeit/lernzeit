import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { pruefeKinderkonto } from './kinderkonto.ts';

const gut = { email: 'max_1_k3f9@lernzeit.internal', password: 'geheim1', name: 'Max', grade: 4, username: 'Max_1' };
const fehler = (aenderung: Record<string, unknown>) => 'fehler' in pruefeKinderkonto({ ...gut, ...aenderung });

Deno.test('Angaben der App gehen durch', () => {
  assertEquals(pruefeKinderkonto(gut), {
    email: 'max_1_k3f9@lernzeit.internal', password: 'geheim1', name: 'Max', grade: 4, username: 'max_1', code: '',
  });
  assertEquals(fehler({ email: 'max_1_@lernzeit.internal' }), false);
  assertEquals(fehler({ invitationCode: '123456' }), false);
});

Deno.test('nur interne Adressen, Benutzername und Passwort nach Regel', () => {
  for (const email of ['a@b.de', 'max@lernzeit.internal.de', 'max@x.de@lernzeit.internal', 'm x@lernzeit.internal', '', null]) {
    assertEquals(fehler({ email }), true, String(email));
  }
  for (const username of ['ab', 'a'.repeat(21), 'max%', 'max müller', '', 5]) assertEquals(fehler({ username }), true, String(username));
  for (const password of ['kurz', 'x'.repeat(73), 'ü'.repeat(40), 123456, undefined]) assertEquals(fehler({ password }), true, String(password));
  for (const invitationCode of ['12345', '1234567', '12345a']) assertEquals(fehler({ invitationCode }), true, invitationCode);
  assertEquals('fehler' in pruefeKinderkonto(null), true);
});

Deno.test('Klasse und Name werden zurechtgerückt statt abgewiesen', () => {
  const mit = (a: Record<string, unknown>) => pruefeKinderkonto({ ...gut, ...a }) as { grade: number; name: string };
  assertEquals([mit({ grade: 11 }).grade, mit({ grade: 0 }).grade, mit({ grade: '7' }).grade, mit({ grade: null }).grade], [1, 1, 7, 1]);
  assertEquals([mit({ name: '' }).name, mit({ name: 'a'.repeat(80) }).name.length, mit({ name: 'Max\nMuster' }).name], ['max_1', 50, 'Max Muster']);
});
