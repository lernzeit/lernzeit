import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { nachfrage, STUFEN } from './nachfrage-vorlagen.ts';

Deno.test('nachfrage: jede Stufe hat Widerspruch, Pflichtangaben und keine Werbung', () => {
  for (const s of STUFEN) {
    const m = nachfrage(s, { name: 'Alex', registriertAm: '2027-01-12T10:00:00Z' });
    assert(m.html.includes('[unsubscribe_url]'), `${s}: Abmeldung fehlt`);
    assert(m.html.includes('widersprechen'), `${s}: Widerspruch fehlt`);
    assert(m.html.includes('HRB 524759'), `${s}: Pflichtangaben fehlen`);
    assert(!/premium|testen|angebot|jetzt|kostenlos/i.test(m.text), `${s}: klingt nach Werbung`);
    assert(m.text.startsWith('Hallo Alex,'), `${s}: Anrede`);
  }
});

Deno.test('nachfrage: Datum, fehlender Name und schädlicher Name', () => {
  assert(nachfrage('ohne_kind', { name: null, registriertAm: '2027-01-12T10:00:00Z' }).text.includes('am 12. Januar bei LernZeit'), 'Datum');
  assert(nachfrage('ohne_kind', { name: ' ', registriertAm: '2027-01-12T10:00:00Z' }).text.startsWith('Hallo,'), 'ohne Name');
  const html = nachfrage('aufgehoert', { name: '<img src=x onerror=alert(1)>', registriertAm: '2027-01-12T10:00:00Z' }).html;
  assertEquals(html.includes('<img'), false);
});
