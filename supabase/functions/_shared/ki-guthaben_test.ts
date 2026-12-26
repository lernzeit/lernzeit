import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { deuteOpenRouter, holeOpenRouter } from './ki-guthaben.ts';

Deno.test('Guthaben: gekauft minus verbraucht, auf Cent', () => {
  assertEquals(deuteOpenRouter(200, { data: { total_credits: 100.5, total_usage: 25.756 } }).guthaben_usd, 74.74);
  assertEquals(deuteOpenRouter(200, { data: { total_credits: 5, total_usage: 5 } }), { anbieter: 'openrouter', guthaben_usd: 0, hinweis: null });
});

Deno.test('Guthaben: ohne echten Wert immer null mit Hinweis', () => {
  for (const [status, antwort] of [[401, {}], [403, { error: 'x' }], [500, null], [200, null], [200, { data: { total_credits: '5', total_usage: 1 } }], [200, { data: {} }]] as const) {
    const g = deuteOpenRouter(status, antwort);
    assertEquals([g.guthaben_usd, typeof g.hinweis], [null, 'string']);
  }
});

Deno.test('Guthaben: Schlüssel und Rohfehler stehen nie in der Antwort', async () => {
  const holen = (() => Promise.reject(new Error('geheim-123 abgelehnt'))) as unknown as typeof fetch;
  const text = JSON.stringify(await holeOpenRouter('geheim-123', holen));
  assertEquals(text.includes('geheim'), false);
  const mitRohtext = (() => Promise.resolve(new Response('{"error":{"message":"roh geheim-123"}}', { status: 403 }))) as unknown as typeof fetch;
  assertEquals(JSON.stringify(await holeOpenRouter('geheim-123', mitRohtext)).includes('roh'), false);
  assertEquals((await holeOpenRouter(undefined)).guthaben_usd, null);
});
