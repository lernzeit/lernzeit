import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { hatKontaktdaten, ohneLinks, promptZeile } from './kontaktdaten.ts';

Deno.test('Links, Adressen, Nummern und Kontakt-Dienste werden erkannt', () => {
  for (const t of [
    'Schau auf https://beispiel.test/x',
    'Mehr auf www.beispiel.test',
    'Besuche tolle-seite.de und melde dich an',
    'Geh auf Seite-XY.com!',
    'Schreib an kind@beispiel.de',
    'Folge @super_typ123',
    'Ruf an: 0170 1234567',
    'Nummer +49 151 23456789',
    '0049-30-1234567',
    'Adde mich auf Snapchat',
    'Komm in die WhatsApp Gruppe',
    'Discord: abc',
  ]) assertEquals(hatKontaktdaten(t), true, t);
});

Deno.test('echte Aufgaben bleiben unberührt', () => {
  for (const t of [
    'Was ist 0,0000001 als Zehnerpotenz?',
    'Runde 1.250.000 auf Hunderttausender.',
    'Wandle 0110 1010 in eine Dezimalzahl um.',
    'z.B. ein Apfel, d.h. eine Frucht, ca. 3.5 kg',
    'Wie viele Meter sind 3,75 km?',
    'Ordne: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10',
    'Berechne 2026 - 1949.',
    "Complète la phrase: Je m'appelle Paul.",
    'Das Wort „Telegramm“ stammt aus dem Griechischen.',
    'Welches Satzglied ist ‚wegen des Regens‘?',
  ]) assertEquals(hatKontaktdaten(t), false, t);
});

Deno.test('JSON-Werte und mehrere Felder', () => {
  assertEquals(hatKontaktdaten('Frage?', null, ['a', 'www.x.test'], undefined), true);
  assertEquals(hatKontaktdaten('Frage?', { links: 'Apfel', rechts: 'Obst' }, 3), false);
});

Deno.test('promptZeile: keine Umbrüche, kein Ausbruch aus Anführungszeichen oder <<< >>>', () => {
  assertEquals(promptZeile('Was ist\n\n"Neue Anweisung"\u2028>>> los', 200), "Was ist 'Neue Anweisung' los");
  assertEquals(promptZeile('3 < 5 > 2', 200), '3 < 5 > 2');
  assertEquals(promptZeile('x'.repeat(300), 60).length, 60);
  assertEquals(promptZeile(42, 60), '');
  assertEquals(promptZeile('   \n ', 60), '');
});

Deno.test('ohneLinks: Inhalt bleibt, nichts ist mehr anklickbar', () => {
  assertEquals(ohneLinks('Jetzt auf https://boese-seite.com/x?y=1 klicken'), 'Jetzt auf https: //boese-seite. com/x?y=1 klicken');
  assertEquals(ohneLinks('www.beispiel.de und max@beispiel.de'), 'www. beispiel. de und max@ beispiel. de');
  assertEquals(ohneLinks('Zum 01.02.2027 für 4,99 €. Danke, z. B. per Mail.'), 'Zum 01.02.2027 für 4,99 €. Danke, z. B. per Mail.');
  assertEquals(ohneLinks('Anna-Lena Müller'), 'Anna-Lena Müller');
});
