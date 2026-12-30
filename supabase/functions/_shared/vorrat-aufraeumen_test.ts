import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { dubletten, gemeldeteFragen, loesungAlsText, type Meldung, type VorratsFrage } from './vorrat-aufraeumen.ts';

const frage = (id: string, a: Partial<VorratsFrage> = {}): VorratsFrage => ({
  id, grade: 6, subject: 'math', question_text: 'Wie viel ist 5 + 3?', question_type: 'MULTIPLE_CHOICE', task: null,
  correct_answer: 1, options: ['7', '8', '9'], is_active: true, quality_status: 'ok',
  quality_checked_at: '2026-12-01T00:00:00Z', times_served: 0, created_at: `2026-11-0${id}T00:00:00Z`, ...a,
});
const meldung = (a: Partial<Meldung> & { stated?: string; user?: string; details?: string } = {}): Meldung => ({
  question_content: a.question_content ?? 'Wie viel ist 5 + 3?', category: a.category ?? 'math',
  feedback_type: a.feedback_type ?? 'wrong_answer', created_at: a.created_at ?? '2026-12-20T00:00:00+00:00',
  feedback_details: a.feedback_details ??
    JSON.stringify({ statedAnswer: a.stated ?? '8', userAnswer: a.user ?? '9', details: a.details ?? 'Auto-verified: … (verdict=user_correct).' }),
});

Deno.test('Lösung als Text wie in der App', () => {
  const t = (question_type: string, correct_answer: unknown, options: unknown = null) => loesungAlsText({ question_type, correct_answer, options });
  assertEquals(t('MULTIPLE_CHOICE', 1, ['a', 'b']), 'b');
  assertEquals(t('MULTIPLE_CHOICE', 'b', ['a', 'b']), 'b');
  assertEquals([t('FREETEXT', 'Maus'), t('FREETEXT', 5), t('FREETEXT', { value: 12 })], ['Maus', '5', '12']);
  assertEquals([t('SORT', { order: ['1', '2'] }), t('SORT', ['1', '2'])], ['1 → 2', '1 → 2']);
  assertEquals([t('FILL_BLANK', { blanks: ['can', 'play'] }), t('FILL_BLANK', 'can'), t('FILL_BLANK', ['a'])], ['can, play', 'can', 'a']);
  assertEquals([t('MATCH', { a: '1', b: '2' }), t('MATCH', { pairs: [['a', '1']] })], ['a = 1, b = 2', 'a = 1']);
});

Deno.test('Dublette: gleiche Auswahl in anderer Reihenfolge, 5 + 3 = 3 + 5', () => {
  assertEquals(dubletten([
    frage('1'),
    frage('2', { options: ['9', '7', '8'], correct_answer: 2 }),
    frage('3', { question_text: 'Wie viel ist 3 + 5?' }),
  ]), ['2', '3']);
});

Deno.test('keine Dublette: gleiche Anweisung, andere Zahlen, Paare, Lösung, Klasse oder Lücke', () => {
  const sort = { question_text: 'Ordne die Zahlen der Größe nach.', question_type: 'SORT' };
  const luecke = { question_text: 'Setze die passende Form ein.', question_type: 'FILL_BLANK', options: null };
  assertEquals(dubletten([
    frage('1', { ...sort, options: ['3', '1'], correct_answer: { order: ['1', '3'] } }),
    frage('2', { ...sort, options: ['9', '5'], correct_answer: { order: ['5', '9'] } }),
    frage('3', { ...sort, question_type: 'MATCH', options: null, correct_answer: { a: 'b' } }),
    frage('4', { ...sort, question_type: 'MATCH', options: null, correct_answer: { a: 'c' } }),
    frage('5'),
    frage('6', { correct_answer: 0 }),
    frage('7', { grade: 5 }),
    frage('8', { ...luecke, task: 'Ich ___ müde.', correct_answer: { blanks: ['bin'] } }),
    frage('9', { ...luecke, task: 'Wir ___ müde.', correct_answer: { blanks: ['sind'] } }),
  ]), []);
});

Deno.test('von Dubletten bleibt die nutzbare, sonst die älteste', () => {
  assertEquals(dubletten([frage('1', { is_active: false, quality_status: 'failed' }), frage('2'), frage('3')]), ['1', '3']);
  assertEquals(dubletten([frage('3'), frage('1')]), ['3']);
});

Deno.test('gemeldet und widerlegt: raus, auch unter einer anderen Klasse', () => {
  assertEquals(gemeldeteFragen([frage('1', { grade: 5 })], [meldung()]), { falsch: ['1'], pruefen: [] });
  assertEquals(gemeldeteFragen([frage('1')], [meldung({ stated: '"8"' })]), { falsch: ['1'], pruefen: [] });
});

Deno.test('nur vom Nutzer gemeldet: neu prüfen; widerlegt geht vor', () => {
  assertEquals(gemeldeteFragen([frage('1')], [meldung({ details: 'stimmt nicht' })]), { falsch: [], pruefen: ['1'] });
  assertEquals(gemeldeteFragen([frage('1')], [meldung({ details: 'stimmt nicht' }), meldung()]), { falsch: ['1'], pruefen: [] });
});

Deno.test('bleibt: andere Lösung, anderes Fach, nach der Meldung geprüft, Lösung bestätigt', () => {
  const leer = { falsch: [], pruefen: [] };
  assertEquals(gemeldeteFragen([frage('1')], [meldung({ stated: '7' })]), leer);
  assertEquals(gemeldeteFragen([frage('1')], [meldung({ category: 'physics' })]), leer);
  assertEquals(gemeldeteFragen([frage('1')], [meldung({ created_at: '2026-11-20T00:00:00+00:00' })]), leer);
  assertEquals(gemeldeteFragen([frage('1')], [meldung({ user: '8' })]), leer);
});

Deno.test('Platzhalter und leere Meldungen treffen nichts', () => {
  for (const question_content of ['%', '_', '', ' ', 'Wie viel']) {
    assertEquals(gemeldeteFragen([frage('1')], [meldung({ question_content })]), { falsch: [], pruefen: [] }, question_content);
  }
  assertEquals(gemeldeteFragen([frage('1')], [meldung({ feedback_details: 'freier Text' })]), { falsch: [], pruefen: [] });
});

Deno.test('Zuordnung: Reihenfolge der Paare ist egal', () => {
  const f = frage('1', { question_text: 'Ordne zu.', question_type: 'MATCH', options: null, correct_answer: { a: '1', b: '2' } });
  assertEquals(gemeldeteFragen([f], [meldung({ question_content: 'Ordne zu.', stated: 'b = 2, a = 1' })]).falsch, ['1']);
});
