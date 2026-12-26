import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { erlaubterPreis, JAHRESPREIS, MONATSPREIS } from './stripe-preise.ts';

Deno.test('Checkout: nur Monats- und Jahrespreis, sonst abgelehnt', () => {
  assertEquals(erlaubterPreis(undefined), MONATSPREIS);
  assertEquals(erlaubterPreis(MONATSPREIS), MONATSPREIS);
  assertEquals(erlaubterPreis(JAHRESPREIS), JAHRESPREIS);
  assertEquals(erlaubterPreis('price_1T0o8dH54M7FMLTcpPW2TJXq'), null);
  assertEquals(erlaubterPreis('price_gratis'), null);
  assertEquals(erlaubterPreis({ id: MONATSPREIS }), null);
});
