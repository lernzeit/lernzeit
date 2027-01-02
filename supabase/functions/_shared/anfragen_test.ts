import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { abgemachteMinuten, zusammenfassen } from './anfragen.ts';

const a = (id: string, parent_id: string, status: string, sekunde: string, mehr = {}) => ({
  id, parent_id, status, child_id: 'kind', requested_minutes: 30, request_message: 'Bitte',
  created_at: `2026-12-29T15:00:${sekunde}Z`, ...mehr,
});
const ids = (l: Array<{ id: string }>) => l.map((x) => x.id);

Deno.test('Anfragen: Zwillinge an beide Elternteile werden eine – genehmigt schlägt offen, offen schlägt abgelehnt', () => {
  assertEquals(ids(zusammenfassen([a('1', 'ich', 'pending', '10.10'), a('2', 'du', 'approved', '10.05')], 'ich')), ['2']);
  assertEquals(ids(zusammenfassen([a('1', 'ich', 'denied', '10.10'), a('2', 'du', 'pending', '10.05')], 'ich')), ['2']);
  assertEquals(ids(zusammenfassen([a('1', 'du', 'pending', '10.10'), a('2', 'ich', 'pending', '10.05')], 'ich')), ['2']);
  assertEquals(ids(zusammenfassen([a('1', 'du', 'denied', '10.10'), a('2', 'ich', 'denied', '10.05')], 'ich')), ['2']);
});

Deno.test('Anfragen: verschiedene bleiben getrennt', () => {
  const liste = [
    a('1', 'ich', 'pending', '10.00'),
    a('2', 'ich', 'pending', '11.00'), // zweimal an dasselbe Elternteil: zwei Anfragen
    a('3', 'du', 'pending', '40.00'), // später
    a('4', 'du', 'pending', '10.00', { requested_minutes: 15 }),
    a('5', 'du', 'pending', '10.00', { child_id: 'anderes' }),
    a('6', 'du', 'pending', '10.00', { request_message: null }),
  ];
  assertEquals(ids(zusammenfassen(liste, 'ich')), ['1', '2', '3', '4', '5', '6']);
  assertEquals(zusammenfassen([], 'ich'), []);
  // Zwei Abmachungen gleich nacheinander erledigt, verschieden beantwortet: zwei Anfragen
  assertEquals(ids(zusammenfassen([{ ...a('1', 'ich', 'denied', '10.10'), abmachung_id: 'x' }, { ...a('2', 'du', 'approved', '10.05'), abmachung_id: 'y' }], 'ich')), ['1', '2']);
});

Deno.test('Abgemachtes zählt zur Obergrenze, nicht gegen die erlernte Zeit', () => {
  const heute = [{ requested_minutes: 15, status: 'approved', abmachung_id: 'x' }, { requested_minutes: 5, status: 'pending', abmachung_id: 'y' },
    { requested_minutes: 10, status: 'denied', abmachung_id: 'z' }, { requested_minutes: 4, status: 'pending', abmachung_id: null }];
  assertEquals(abgemachteMinuten(heute), 20);
  // Wie in App und Server: min(gelernt + Abgemachtes, Grenze) - belegt
  const frei = (gelernt: number, grenze: number) => Math.max(0, Math.min(gelernt + abgemachteMinuten(heute), grenze) - 24);
  assertEquals([frei(10, 60), frei(10, 27), frei(10, 20)], [6, 3, 0]);
});
