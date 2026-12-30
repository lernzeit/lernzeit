import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { premiumLautTabelle, type AboZeile } from './premium-stand.ts';

const ENDE = Date.UTC(2027, 0, 3, 16, 27);
const STUNDE = 60 * 60 * 1000;
const zeile = (a: Partial<AboZeile> = {}): AboZeile => ({
  plan: 'premium', status: 'active', quelle: 'revenuecat', trial_end: new Date(ENDE).toISOString(), cancel_at: null, ...a,
});

Deno.test('Store-Abo bleibt aktiv, bis die Verlängerung gemeldet ist – höchstens 3 Tage', () => {
  assertEquals(premiumLautTabelle(zeile(), ENDE - STUNDE), true);
  assertEquals(premiumLautTabelle(zeile(), ENDE + 7 * STUNDE), true);
  assertEquals(premiumLautTabelle(zeile(), ENDE + 73 * STUNDE), false);
});

Deno.test('gekündigt oder abgelaufen: das Ende gilt genau', () => {
  const z = zeile({ cancel_at: new Date(ENDE).toISOString() });
  assertEquals(premiumLautTabelle(z, ENDE - STUNDE), true);
  assertEquals(premiumLautTabelle(z, ENDE + STUNDE), false);
});

Deno.test('Testphase und Geschenk: keine Frist', () => {
  const z = zeile({ quelle: null, status: 'trialing' });
  assertEquals(premiumLautTabelle(z, ENDE - STUNDE), true);
  assertEquals(premiumLautTabelle(z, ENDE + STUNDE), false);
});

Deno.test('kein Premium: ohne Zeile, kostenlos, beendet, ohne Ende', () => {
  for (const z of [null, undefined, zeile({ plan: 'free' }), zeile({ status: 'canceled' }), zeile({ trial_end: null })]) {
    assertEquals(premiumLautTabelle(z, ENDE - STUNDE), false);
  }
});
