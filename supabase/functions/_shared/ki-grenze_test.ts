import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { KI_TAGESGRENZEN, kiGrenzeErreicht } from './ki-grenze.ts';

const mitStand = (n: number, aufrufe: unknown[] = []) => ({
  rpc: (name: string, args: Record<string, unknown>) => {
    aufrufe.push([name, args]);
    return Promise.resolve({ data: n, error: null });
  },
});

Deno.test('bis zur Grenze erlaubt, danach nicht', async () => {
  assertEquals(await kiGrenzeErreicht(mitStand(1), 'u', 'frage'), false);
  assertEquals(await kiGrenzeErreicht(mitStand(KI_TAGESGRENZEN.frage), 'u', 'frage'), false);
  assertEquals(await kiGrenzeErreicht(mitStand(KI_TAGESGRENZEN.frage + 1), 'u', 'frage'), true);
  assertEquals(await kiGrenzeErreicht(mitStand(KI_TAGESGRENZEN.lernplan + 1), 'u', 'lernplan'), true);
});

Deno.test('zählt genau einmal, für das richtige Konto', async () => {
  const aufrufe: unknown[] = [];
  await kiGrenzeErreicht(mitStand(1, aufrufe), 'konto-1', 'tutor');
  assertEquals(aufrufe, [['ki_nutzung_zaehlen', { p_user: 'konto-1', p_art: 'tutor' }]]);
});

Deno.test('Server-Aufrufe werden nicht gezählt', async () => {
  const aufrufe: unknown[] = [];
  assertEquals(await kiGrenzeErreicht(mitStand(9999, aufrufe), null, 'frage'), false);
  assertEquals(aufrufe, []);
});

Deno.test('Zähler gestört: weiterlassen', async () => {
  assertEquals(await kiGrenzeErreicht({ rpc: () => Promise.resolve({ data: null, error: { message: 'weg' } }) }, 'u', 'frage'), false);
  assertEquals(await kiGrenzeErreicht({ rpc: () => Promise.reject(new Error('Netz')) }, 'u', 'frage'), false);
});
