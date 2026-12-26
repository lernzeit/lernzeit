import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { notwegAnfrage, notwegErlaubt, versuchZeit } from './ki-notweg.ts';
import { callAI } from './ai-client.ts';

const frage = [{ role: 'user', content: 'Hallo' }];

Deno.test('Notweg nur mit Schlüssel, nur wo jemand wartet, nie mit Bildern', () => {
  assertEquals(notwegErlaubt('question_generator_live', frage, 'k'), true);
  assertEquals(notwegErlaubt('question_generator_live', frage, undefined), false);
  assertEquals(notwegErlaubt('question_generator_batch', frage, 'k'), false);
  assertEquals(notwegErlaubt('quality_check', frage, 'k'), false);
  assertEquals(notwegErlaubt(undefined, frage, 'k'), false);
  assertEquals(notwegErlaubt('learning_plan', [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:' } }] }], 'k'), false);
});

Deno.test('Zeitgrenze: Gemini und OpenRouter zusammen höchstens 18 Sekunden', () => {
  assertEquals(versuchZeit(0, 12_000), 12_000);
  assertEquals(versuchZeit(12_000, 12_000), 6_000);
  assertEquals(versuchZeit(17_000, 12_000), null);
});

Deno.test('Anfrage im OpenAI-Format', () => {
  assertEquals(notwegAnfrage({ messages: frage, stream: true }, 'minimal', 500), {
    messages: frage, stream: true, stream_options: { include_usage: true }, max_tokens: 500, reasoning_effort: 'low',
  });
  assertEquals(notwegAnfrage({ messages: frage, tools: [1], tool_choice: 'x' }, 'medium', null), {
    messages: frage, tools: [1], tool_choice: 'x', reasoning_effort: 'medium',
  });
});

// ── Ganze Kette mit nachgestellten Antworten ──
// Je Test eigene Anbieter-Fehler: callAI merkt sich Ausfälle (exhaustedUntil).
async function mitNetz<T>(antwort: (ziel: string) => Response, schluessel: boolean, tu: (ziele: string[]) => Promise<T>): Promise<T> {
  const original = globalThis.fetch;
  const ziele: string[] = [];
  Deno.env.set('GEMINI_API_KEY', 'g');
  Deno.env.set('OPENROUTER_API_KEY', 'o');
  Deno.env.set('SUPABASE_URL', 'https://test.invalid');
  if (schluessel) Deno.env.set('PRIVATEMODE_API_KEY', 'p');
  globalThis.fetch = ((url: string) => {
    const ziel = String(url).includes('googleapis') ? 'gemini' : String(url).includes('openrouter') ? 'openrouter' : 'notweg';
    ziele.push(ziel);
    return Promise.resolve(antwort(ziel));
  }) as typeof fetch;
  try {
    return await tu(ziele);
  } finally {
    globalThis.fetch = original;
    for (const k of ['GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'SUPABASE_URL', 'PRIVATEMODE_API_KEY']) Deno.env.delete(k);
  }
}
const ok = (text: string) => new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
const anfrage = { model: 'google/gemini-3.1-flash-lite', messages: frage };

Deno.test('Kette: OpenRouter antwortet → Notweg bleibt aus', async () => {
  await mitNetz((z) => z === 'openrouter' ? ok('or') : new Response('{}', { status: 429 }), true, async (ziele) => {
    const r = await callAI(anfrage, undefined, 'ai_explain');
    assertEquals([r.provider, ziele], ['openrouter', ['gemini', 'openrouter']]);
  });
});

Deno.test('Kette: 429 → mit Schlüssel Notweg, ohne Schlüssel wie bisher 429', async () => {
  const netz = (z: string) => z === 'notweg' ? ok('pm') : new Response('{}', { status: 429 });
  await mitNetz(netz, true, async (ziele) => {
    const r = await callAI(anfrage, undefined, 'ai_explain');
    assertEquals([r.provider, r.response.status, ziele], ['privatemode', 200, ['gemini', 'openrouter', 'notweg']]);
  });
  await mitNetz(netz, false, async (ziele) => {
    const r = await callAI(anfrage, undefined, 'ai_explain');
    assertEquals([r.provider, r.response.status, ziele], ['gemini_direct', 429, ['gemini']]);
  });
});

Deno.test('Kette: Guthaben leer bei beiden → Notweg; Hintergrundjob nicht', async () => {
  const netz = (z: string) => z === 'notweg' ? ok('pm') : new Response('{}', { status: 402 });
  await mitNetz(netz, true, async (ziele) => {
    const r = await callAI(anfrage, undefined, 'question_generator_live');
    assertEquals([r.provider, ziele], ['privatemode', ['gemini', 'openrouter', 'notweg']]);
    // Beide sind jetzt als leer vermerkt: der nächste Aufruf geht direkt zum Notweg
    const zwei = await callAI(anfrage, undefined, 'question_generator_live');
    assertEquals([zwei.provider, ziele.length], ['privatemode', 4]);
    await assertRejects(() => callAI(anfrage, undefined, 'quality_check'), Error, 'All AI models');
    assertEquals(ziele.length, 4);
  });
});

Deno.test('Kette: Notweg scheitert → Fehler wie bisher', async () => {
  await mitNetz(() => new Response('{}', { status: 503 }), true, async () => {
    await assertRejects(() => callAI(anfrage, undefined, 'ai_tutor'), Error, 'All AI models');
  });
});
