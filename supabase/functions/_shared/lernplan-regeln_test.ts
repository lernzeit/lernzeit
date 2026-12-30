import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { fachAusText, heuteInDeutschland, planLesen, planTage } from './lernplan-regeln.ts';

Deno.test('Plantage: ohne Datum 5, sonst Tage bis zum Test, hoechstens 5', () => {
  const heute = '2026-10-04';
  assertEquals(planTage(null, heute), 5);
  assertEquals(planTage('2026-10-04', heute), 1); // Test heute: kurz wiederholen
  assertEquals(planTage('2026-10-05', heute), 1); // morgen
  assertEquals(planTage('2026-10-07', heute), 3);
  assertEquals(planTage('2026-10-09', heute), 5);
  assertEquals(planTage('2026-11-30', heute), 5);
  assertEquals(planTage('2026-10-03', heute), null); // vorbei
  assertEquals(planTage('irgendwann', heute), null);
});

Deno.test('Monatswechsel und Schaltjahr', () => {
  assertEquals(planTage('2028-03-01', '2028-02-27'), 3);
  assertEquals(planTage('2026-11-02', '2026-10-31'), 2);
});

Deno.test('Heute in deutscher Zeit: 23:30 UTC ist schon der naechste Tag', () => {
  assertEquals(heuteInDeutschland(new Date('2026-10-04T23:30:00Z')), '2026-10-05');
  assertEquals(heuteInDeutschland(new Date('2026-10-04T12:00:00Z')), '2026-10-04');
});

Deno.test('Fach aus dem Thema: eindeutig und zur Klasse passend', () => {
  assertEquals(fachAusText('Mathe-Test über Bruchrechnung', 6), 'math');
  assertEquals(fachAusText('Deutscharbeit: Erörterung schreiben', 9), 'german');
  assertEquals(fachAusText('English test simple past', 6), 'english');
  assertEquals(fachAusText('Französisch: Vokabeln Unité 2', 6), 'french');
  assertEquals(fachAusText('passé composé mit être', 8), 'french');
  assertEquals(fachAusText('Franzoesisch Test', 7), 'french');
  assertEquals(fachAusText('Französische Revolution', 8), null); // Geschichte, die KI entscheidet
  assertEquals(fachAusText('Französisch', 3), null); // erst ab Klasse 5
  assertEquals(fachAusText('HSU Probe Wasserkreislauf', 3), 'science');
  assertEquals(fachAusText('Arbeit am Mittwoch', 5), null); // unklar
  assertEquals(fachAusText('Vokabeltest Unit 3', 6), null); // Englisch oder Latein
  assertEquals(fachAusText('Chemie Säuren und Basen', 5), null); // Chemie erst ab Klasse 7
  assertEquals(fachAusText('Mathe und Physik', 8), null); // zwei Fächer
});

Deno.test('Plan lesen: Liste, Code-Block, Liste im Objekt; Fach und Tage einheitlich', () => {
  const tag = { day: 7, title: 'Brüche', focus: 'Kürzen', goals: ['a', 3, ''], exercises: ['x'], appCategory: 'german', estimatedMinutes: 25, tip: 'Pause' };
  const soll = [{ day: 1, title: 'Brüche', focus: 'Kürzen', goals: ['a'], exercises: ['x'], appCategory: 'math', estimatedMinutes: 25, tip: 'Pause' }];
  assertEquals(planLesen(JSON.stringify([tag]), 5, 'math'), soll);
  assertEquals(planLesen('```json\n' + JSON.stringify([tag]) + '\n```', 5, 'math'), soll);
  assertEquals(planLesen(JSON.stringify({ plan: [tag] }), 5, 'math'), soll);
  assertEquals(planLesen(JSON.stringify([tag, tag, tag]), 2, 'math')?.map((t) => t.day), [1, 2]);
});

Deno.test('Plan lesen: Unbrauchbares wird nicht gespeichert', () => {
  for (const roh of ['', 'kein JSON', '{}', '[]', 'null', '{"error":"nein"}', '["Tag 1"]', '[{"goals":["a"]}]']) {
    assertEquals(planLesen(roh, 5, 'math'), null, roh);
  }
});

Deno.test('Plan lesen: fehlende oder unsinnige Angaben ergänzen', () => {
  const [t] = planLesen('[{"focus":"Verben","estimatedMinutes":"viel"}]', 5, 'german')!;
  assertEquals([t.title, t.focus, t.goals, t.exercises, t.estimatedMinutes, t.tip], ['Verben', 'Verben', [], [], 20, '']);
});
