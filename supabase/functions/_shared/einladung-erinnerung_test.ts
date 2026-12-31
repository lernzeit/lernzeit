import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { einladungErinnern, stufeOhneKind } from './einladung-erinnerung.ts';

const jetzt = Date.parse('2027-01-10T12:00:00Z');
const vor = (stunden: number) => new Date(jetzt - stunden * 3_600_000).toISOString();
const einladung = (geteiltVor: number | null, mehr = {}) => ({
  parent_id: 'p', geteilt_am: geteiltVor === null ? null : vor(geteiltVor), expires_at: vor(-48), ...mehr,
});
const wer = (e: ReturnType<typeof einladung>[], verbunden: Array<{ parent_id: string; created_at: string }> = [], schon: string[] = [], stunde = 13) =>
  einladungErinnern(e, verbunden, new Set(schon), jetzt, stunde);

Deno.test('Einladung: erinnert erst 24 Stunden nach dem Teilen', () => {
  assertEquals(wer([einladung(23.9)]), []);
  assertEquals(wer([einladung(24)]), ['p']);
  assertEquals(wer([einladung(null)]), []);
});

Deno.test('Einladung: höchstens einmal, auch bei zwei Codes', () => {
  assertEquals(wer([einladung(30), einladung(50)]), ['p']);
  assertEquals(wer([einladung(30)], [], ['p']), []);
});

Deno.test('Einladung: nicht nach Ablauf und nicht, wenn seitdem ein Kind verbunden wurde', () => {
  assertEquals(wer([einladung(30, { expires_at: vor(1) })]), []);
  assertEquals(wer([einladung(30)], [{ parent_id: 'p', created_at: vor(2) }]), []);
  // Geschwister: Das erste Kind war schon vorher verbunden, die Einladung gilt dem zweiten
  assertEquals(wer([einladung(30)], [{ parent_id: 'p', created_at: vor(500) }]), ['p']);
});

Deno.test('Einladung: nicht nachts', () => {
  assertEquals([7, 8, 19, 20].map((h) => wer([einladung(30)], [], [], h).length), [0, 1, 1, 0]);
});

Deno.test('Ohne Kind: Stufe 1 und 2 wie bisher, aber nicht nach geteilter Einladung', () => {
  const nichts = { stufe1: false, stufe2: false };
  assertEquals(stufeOhneKind(23, nichts, false), null);
  assertEquals(stufeOhneKind(24, nichts, false), 1);
  assertEquals(stufeOhneKind(80, nichts, false), 1);
  assertEquals(stufeOhneKind(60, { stufe1: true, stufe2: false }, false), null);
  assertEquals(stufeOhneKind(72, { stufe1: true, stufe2: false }, false), 2);
  assertEquals(stufeOhneKind(200, { stufe1: true, stufe2: true }, false), null);
  assertEquals(stufeOhneKind(80, nichts, true), null);
});
