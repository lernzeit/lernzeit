/**
 * Tests der Missbrauchsbremse.
 *
 * Die Grenzfaelle sind sicherheitsrelevant: Wird zu frueh abgewiesen, sperrt
 * man Kinder aus; wird zu spaet abgewiesen, ist die Bremse wirkungslos.
 *
 * Ausfuehren: deno test supabase/functions/_shared/signup-limit_test.ts
 */

import { assertEquals, assertNotEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { SIGNUP_LIMIT_PER_HOUR, enforceSignupLimit, herkunft, originHash } from './signup-limit.ts';

// originHash faellt ohne Schluessel auf "unbekannt" zurueck — dann waeren alle
// Hashes gleich und die Pruefung auf Unterscheidbarkeit liefe ins Leere. Der
// Test setzt deshalb selbst einen, statt sich auf die Umgebung zu verlassen.
if (!Deno.env.get('SIGNUP_RATELIMIT_SALT') && !Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) {
  Deno.env.set('SIGNUP_RATELIMIT_SALT', 'testschluessel-nur-fuer-diesen-lauf');
}

const cors = { 'Access-Control-Allow-Origin': '*' };

const reqMit = (ip: string) =>
  new Request('https://example.test', { headers: { 'x-forwarded-for': ip } });

/** Zaehler-Attrappe: `vorher` Eintraege in der letzten Stunde, merkt sich Einfuegungen und Loeschungen. */
function fakeDb(vorher: number, opts: { error?: string } = {}) {
  const inserts: unknown[] = [];
  const geloescht: unknown[] = [];
  return {
    inserts,
    geloescht,
    from() {
      return {
        select: () => ({
          eq: () => ({
            gte: () =>
              Promise.resolve(
                opts.error
                  ? { count: null, error: { message: opts.error } }
                  : { count: vorher + inserts.length - geloescht.length, error: null },
              ),
          }),
        }),
        insert: (row: unknown) => {
          inserts.push(row);
          return { select: () => ({ single: () => Promise.resolve({ data: { id: inserts.length }, error: null }) }) };
        },
        delete: () => ({
          lt: () => Promise.resolve({ error: null }),
          eq: (_spalte: string, id: unknown) => {
            geloescht.push(id);
            return Promise.resolve({ error: null });
          },
        }),
      };
    },
  };
}

Deno.test('unter dem Kontingent: durchlassen und vermerken', async () => {
  const db = fakeDb(SIGNUP_LIMIT_PER_HOUR - 1);
  const res = await enforceSignupLimit(db, reqMit('203.0.113.7'), cors);
  assertEquals(res, null);
  assertEquals([db.inserts.length, db.geloescht.length], [1, 0]);
});

Deno.test('genau am Kontingent: abweisen mit 429, der Versuch zaehlt nicht mit', async () => {
  const db = fakeDb(SIGNUP_LIMIT_PER_HOUR);
  const res = await enforceSignupLimit(db, reqMit('203.0.113.7'), cors);
  assertEquals(res?.status, 429);
  assertEquals(db.geloescht, [1]);
});

Deno.test('darueber: ebenfalls abweisen', async () => {
  const db = fakeDb(SIGNUP_LIMIT_PER_HOUR + 50);
  const res = await enforceSignupLimit(db, reqMit('203.0.113.7'), cors);
  assertEquals(res?.status, 429);
});

Deno.test('gleichzeitige Aufrufe: hoechstens das Kontingent kommt durch', async () => {
  const db = fakeDb(0);
  const antworten = await Promise.all(
    Array.from({ length: 40 }, () => enforceSignupLimit(db, reqMit('203.0.113.7'), cors)),
  );
  const durch = antworten.filter((r) => r === null).length;
  assertEquals(durch <= SIGNUP_LIMIT_PER_HOUR, true, `${durch} durchgelassen`);
});

Deno.test('Zaehler nicht lesbar: durchlassen statt aussperren', async () => {
  const db = fakeDb(0, { error: 'connection lost' });
  const res = await enforceSignupLimit(db, reqMit('203.0.113.7'), cors);
  assertEquals(res, null);
});

Deno.test('Adresse wird nie im Klartext vermerkt', async () => {
  const db = fakeDb(0);
  await enforceSignupLimit(db, reqMit('203.0.113.7'), cors);
  const row = JSON.stringify(db.inserts[0]);
  assertEquals(row.includes('203.0.113.7'), false);
});

Deno.test('originHash: gleich fuer dieselbe Adresse, verschieden fuer andere', async () => {
  const a1 = await originHash(reqMit('203.0.113.7'));
  const a2 = await originHash(reqMit('203.0.113.7'));
  const b = await originHash(reqMit('198.51.100.9'));
  assertEquals(a1, a2);
  assertNotEquals(a1, b);
});

Deno.test('originHash: nimmt den ersten Eintrag der Weiterleitungskette', async () => {
  const direkt = await originHash(reqMit('203.0.113.7'));
  const kette = await originHash(reqMit('203.0.113.7, 70.41.3.18, 150.172.238.178'));
  assertEquals(direkt, kette);
});

Deno.test('erfundene Weiterleitung ergibt kein neues Kontingent', () => {
  const mit = (xff: string) =>
    herkunft(new Request('https://example.test', { headers: { 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': xff } }));
  assertEquals([mit('1.1.1.1'), mit('2.2.2.2, 203.0.113.7')], ['203.0.113.7', '203.0.113.7']);
});

Deno.test('Adresse eines Workers ist niemandes Adresse', () => {
  const r = new Request('https://example.test', {
    headers: { 'cf-connecting-ip': '2a06:98c0:3600::103', 'x-forwarded-for': '203.0.113.7' },
  });
  assertEquals(herkunft(r), '203.0.113.7');
});

Deno.test('IPv6 zaehlt je Anschluss (/64)', () => {
  const von = (ip: string) => herkunft(new Request('https://example.test', { headers: { 'cf-connecting-ip': ip } }));
  assertEquals(von('2001:db8:1:2::1'), '2001:db8:1:2');
  assertEquals(von('2001:0DB8:0001:0002:aaaa:bbbb:cccc:dddd'), '2001:db8:1:2');
  assertEquals(von('2001:db8::1'), '2001:db8:0:0');
  assertEquals(von('::ffff:203.0.113.7'), '203.0.113.7');
  assertNotEquals(von('2001:db8:1:2::1'), von('2001:db8:1:3::1'));
});

Deno.test('ohne Adresse: gemeinsamer Zaehler statt gar keiner', async () => {
  const ohne = await originHash(new Request('https://example.test'));
  assertEquals(ohne, 'unbekannt');
});
