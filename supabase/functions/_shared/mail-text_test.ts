import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { htmlSicher, nameFuerMail } from './mail-text.ts';

Deno.test('Mail: Text wird nie zu Auszeichnung', () => {
  assertEquals(htmlSicher(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
});

Deno.test('Mail: Name bleibt ein Name', () => {
  assertEquals(nameFuerMail('Mia-Sophie'), 'Mia-Sophie');
  assertEquals(nameFuerMail('Mia\r\nBcc: x'), 'Mia Bcc: x');
  assertEquals(nameFuerMail('Gewinn https://boese.example/a'), 'Gewinn');
  assertEquals(nameFuerMail('boese.de/login'), 'Dein Kind');
  assertEquals(nameFuerMail(null), 'Dein Kind');
});
