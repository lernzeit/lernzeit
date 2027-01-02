import { assert, assertEquals, assertStringIncludes } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { anfrageMail, elternteilNeuMail, mitteilungAngekommen } from './anfrage-mail.ts';

Deno.test('Anfrage-Mail: Name sicher eingesetzt, Link zur Anfrage, Nachricht nur als Hinweis', () => {
  const mail = anfrageMail({ kindName: 'Mia & <b>Max</b>', minuten: 30, mitNachricht: true, anfrageId: 'abc-1' });
  assertEquals(mail.betreff, '📱 Mia & <b>Max</b> möchte Bildschirmzeit');
  assertStringIncludes(mail.html, 'Mia &amp; &lt;b&gt;Max&lt;/b&gt;');
  assertStringIncludes(mail.html, 'href="https://lernzeit.app?action=approve_request&amp;request_id=abc-1"');
  assertStringIncludes(mail.html, 'Dazu gibt es eine Nachricht.');
  assert(!anfrageMail({ kindName: 'Mia', minuten: 5, mitNachricht: false, anfrageId: 'x' }).html.includes('Nachricht'));
  const abgemacht = anfrageMail({ kindName: 'Mia', minuten: 15, mitNachricht: false, anfrageId: 'x', aufgabe: '20 Minuten <i>lesen</i>' }).html;
  assertStringIncludes(abgemacht, 'hat „20 Minuten &lt;i&gt;lesen&lt;/i&gt;“ als erledigt gemeldet');
  assert(!abgemacht.includes('fleißig gelernt'));
});

Deno.test('Neues Elternteil: Namen sicher eingesetzt, ohne Namen lesbar', () => {
  const mail = elternteilNeuMail({ kindName: 'Mia', neuName: '<i>Opa</i>' });
  assertEquals(mail.betreff, '👥 Neues Elternteil bei Mia');
  assertStringIncludes(mail.html, 'Das Konto <strong>&lt;i&gt;Opa&lt;/i&gt;</strong> ist jetzt mit <strong>Mia</strong> verbunden');
  assertStringIncludes(elternteilNeuMail({ kindName: 'Mia', neuName: '' }).html, 'Ein weiteres Konto ist jetzt mit');
});

Deno.test('OneSignal: leere Versand-Nummer heißt, niemand hat die Mitteilung bekommen', () => {
  assert(mitteilungAngekommen({ id: '0e70322d', external_id: null }));
  assert(mitteilungAngekommen({ id: '4bdb27de', errors: { invalid_player_ids: ['x'] } }));
  for (const a of [{ id: '', errors: { invalid_player_ids: ['x'] } }, { id: '', errors: ['All included players are not subscribed'] },
    { skipped: true, reason: 'no_devices' }, { error: 'Error: 500' }, null, undefined]) assertEquals(mitteilungAngekommen(a), false);
});
