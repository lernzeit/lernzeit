/**
 * Welche Fragen räumt `cache-cleanup` aus dem gemeinsamen Vorrat? (30.12.2026)
 *
 * Bis dahin verglich der Job nur den Fragetext. Das ging dreifach schief:
 * - „Ordne die Zahlen der Größe nach“ mit anderen Zahlen galt als Dublette (98 von 149 „Dubletten“ waren keine).
 * - Gemeldete Fragen suchte er in der Klasse des Kindes. Im Vorrat stehen sie unter der Klasse des Stoffs, oft eine
 *   darunter – so blieben alle bis auf eine liegen.
 * - Der gemeldete Text ging als Suchmuster in die Datenbank: Eine Meldung mit dem Inhalt „%“ hätte jede Nacht fünf
 *   beliebige Fragen gelöscht.
 */
import { antwortenGleich, loesungBestaetigt } from './meldungen.ts';
import { fragenText } from './prefill-ziele.ts';
import { answerToString } from './quality-verdict.ts';

export interface VorratsFrage {
  id: string;
  grade: number;
  subject: string;
  question_text: string;
  question_type: string;
  task: unknown;
  correct_answer: unknown;
  options: unknown;
  is_active: boolean | null;
  quality_status: string | null;
  quality_checked_at: string | null;
  times_served: number | null;
  created_at: string;
}

export interface Meldung {
  question_content: string | null;
  category: string | null;
  feedback_type: string;
  feedback_details: unknown;
  created_at: string;
}

const glatt = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();
const ohneZitat = (t: string) => t.trim().replace(/^["„“”‚‘«»]+|["„“”‚‘«»]+$/g, '');

/** Lösung so, wie die App sie in eine Meldung schreibt (`statedAnswerText` in LearningGame). */
export function loesungAlsText(f: Pick<VorratsFrage, 'question_type' | 'correct_answer' | 'options'>): string {
  const a = f.correct_answer;
  const o = a && typeof a === 'object' && !Array.isArray(a) ? a as Record<string, unknown> : null;
  const liste = (v: unknown) => (Array.isArray(v) ? v : v === null || v === undefined ? [] : [v]).map(String);
  switch (f.question_type) {
    case 'SORT':
      return liste(o ? o.order : a).join(' → ');
    case 'FILL_BLANK':
      return liste(o ? o.blanks : a).join(', ');
    case 'MATCH':
      return (Array.isArray(o?.pairs) ? o.pairs as unknown[][] : Object.entries(o ?? {})).map(([l, r]) => `${l} = ${r}`).join(', ');
    default:
      return answerToString(o && 'value' in o ? o.value : a, f.question_type, f.options);
  }
}

/** Zuordnungen kommen aus der Datenbank in anderer Reihenfolge zurück. */
const paareSortiert = (typ: string, text: string) => (typ === 'MATCH' ? text.split(/,\s*/).sort().join(', ') : text);

function schluessel(f: VorratsFrage): string {
  let text = glatt(fragenText(f.question_text, f.task));
  // 3 + 4 und 4 + 3 sind dieselbe Aufgabe
  if (f.subject === 'math') {
    text = text.replace(/(\d+)\s*([+×*])\s*(\d+)/g, (_m, a, op, b) => [Number(a), Number(b)].sort((x, y) => x - y).join(op));
  }
  const optionen = Array.isArray(f.options) ? f.options.map((x) => glatt(String(x))).sort() : [];
  return JSON.stringify([f.grade, f.subject, f.question_type, text, optionen, glatt(paareSortiert(f.question_type, loesungAlsText(f)))]);
}

/** Überzählige Fragen: gleiche Aufgabe, gleiche Auswahl, gleiche Lösung. Es bleibt die nutzbare, sonst die älteste. */
export function dubletten(fragen: VorratsFrage[]): string[] {
  const nutzbar = (f: VorratsFrage) => f.is_active !== false && f.quality_status !== 'failed';
  const beste = new Map<string, VorratsFrage>();
  const weg: string[] = [];
  for (const f of fragen) {
    const k = schluessel(f);
    const bisher = beste.get(k);
    if (!bisher) {
      beste.set(k, f);
      continue;
    }
    const besser = nutzbar(f) === nutzbar(bisher) ? f.created_at < bisher.created_at : nutzbar(f);
    weg.push(besser ? bisher.id : f.id);
    if (besser) beste.set(k, f);
  }
  return weg;
}

/**
 * Gemeldete Fragen, die noch im Vorrat stehen – gleiche Aufgabe mit gleicher Lösung, egal unter welcher Klasse.
 *
 * `falsch`: Beim Nachprüfen hat die KI die Lösung widerlegt. `pruefen`: Nur der Nutzer sagt es, das entscheidet die
 * Qualitätsprüfung. Wurde die Frage nach der Meldung schon geprüft, gilt dieses Urteil.
 */
export function gemeldeteFragen(fragen: VorratsFrage[], meldungen: Meldung[]): { falsch: string[]; pruefen: string[] } {
  const nachText = new Map<string, VorratsFrage[]>();
  for (const f of fragen) {
    const k = `${f.subject}|${glatt(f.question_text)}`;
    nachText.set(k, [...(nachText.get(k) ?? []), f]);
  }

  const falsch = new Set<string>();
  const pruefen = new Set<string>();
  for (const m of meldungen) {
    if (!m.question_content?.trim() || (m.feedback_type === 'wrong_answer' && loesungBestaetigt(m.feedback_details))) continue;
    let d: { statedAnswer?: unknown; details?: unknown } = {};
    try {
      const roh = typeof m.feedback_details === 'string' ? JSON.parse(m.feedback_details) : m.feedback_details;
      if (roh && typeof roh === 'object') d = roh;
    } catch { /* freier Text aus alten Fassungen */ }
    if (typeof d.statedAnswer !== 'string') continue;
    const gemeldet = ohneZitat(d.statedAnswer);

    for (const f of nachText.get(`${m.category}|${glatt(m.question_content)}`) ?? []) {
      const typ = f.question_type;
      if (!antwortenGleich(paareSortiert(typ, gemeldet), paareSortiert(typ, ohneZitat(loesungAlsText(f))))) continue;
      if (f.quality_checked_at && Date.parse(f.quality_checked_at) > Date.parse(m.created_at)) continue;
      const widerlegt = m.feedback_type === 'wrong_answer' && typeof d.details === 'string' && d.details.startsWith('Auto-verified');
      (widerlegt ? falsch : pruefen).add(f.id);
    }
  }
  for (const id of falsch) pruefen.delete(id);
  return { falsch: [...falsch], pruefen: [...pruefen] };
}
