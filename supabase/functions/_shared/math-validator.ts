/**
 * Deterministic math validation.
 *
 * Checks whether a stated answer to a math question is arithmetically correct,
 * WITHOUT calling an LLM. Only handles patterns it can parse safely — everything
 * else returns `applicable: false` so the caller can fall back to an LLM check.
 */

export interface MathValidationResult {
  /** false → deterministic validation not possible, use the LLM fallback. */
  applicable: boolean;
  /** true/false when applicable, null otherwise. */
  valid: boolean | null;
  /** The computed expected value (as string) when applicable. */
  expected?: string;
  /** Machine-readable reason / matched pattern. */
  reason: string;
}

const NOT_APPLICABLE = (reason: string): MathValidationResult =>
  ({ applicable: false, valid: null, reason });

/** Length/mass/volume/time conversion factors to a base unit. */
const UNIT_FACTORS: Record<string, { dim: string; factor: number }> = {
  mm: { dim: 'length', factor: 0.001 },
  cm: { dim: 'length', factor: 0.01 },
  dm: { dim: 'length', factor: 0.1 },
  m:  { dim: 'length', factor: 1 },
  km: { dim: 'length', factor: 1000 },
  mg: { dim: 'mass', factor: 0.000001 },
  g:  { dim: 'mass', factor: 0.001 },
  kg: { dim: 'mass', factor: 1 },
  t:  { dim: 'mass', factor: 1000 },
  ml: { dim: 'volume', factor: 0.001 },
  cl: { dim: 'volume', factor: 0.01 },
  l:  { dim: 'volume', factor: 1 },
  s:   { dim: 'time', factor: 1 },
  sek: { dim: 'time', factor: 1 },
  min: { dim: 'time', factor: 60 },
  h:   { dim: 'time', factor: 3600 },
  std: { dim: 'time', factor: 3600 },
  '€': { dim: 'money', factor: 1 },
  eur: { dim: 'money', factor: 1 },
  ct:  { dim: 'money', factor: 0.01 },
  cent: { dim: 'money', factor: 0.01 },
};

/** Parses a German number ("3,5", "1.000", "12") into a JS number. */
export function parseGermanNumber(raw: string): number | null {
  const cleaned = raw.trim()
    .replace(/\s/g, '')
    .replace(/\.(?=\d{3}\b)/g, '') // thousands separator
    .replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** Extracts `{ value, unit }` from an answer like "12 cm" / "3,5 kg" / "7". */
export function parseValueWithUnit(raw: string): { value: number; unit: string | null } | null {
  const text = raw.trim().replace(/^=\s*/, '').replace(/^[−–]\s*/, '-');
  const m = text.match(/^(-?[\d.,]+)\s*([a-zA-Zä€]{0,4})\.?$/);
  if (!m) return null;
  const value = parseGermanNumber(m[1]);
  if (value === null) return null;
  const unitRaw = (m[2] ?? '').toLowerCase();
  return { value, unit: unitRaw.length > 0 ? unitRaw : null };
}

function toBase(value: number, unit: string | null): { value: number; dim: string | null } {
  if (!unit) return { value, dim: null };
  const info = UNIT_FACTORS[unit];
  if (!info) return { value, dim: null };
  return { value: value * info.factor, dim: info.dim };
}

/** Bringt deutsche Schreibweisen (1.000, 3,5, ·, :, „mal“) in die Form für `berechne`. */
export function normalizeExpression(input: string): string {
  return input
    .replace(/[−–—]/g, '-')
    // Deutsche Tausenderpunkte: "1.000.000" ist eine Million, nicht 1,0.
    // Ohne das wurde "1.000.000 - 150.000" als 1 - 150 gerechnet und die
    // richtige Antwort 850000 verworfen (Befund 27.09.2026). Nur Gruppen aus
    // genau drei Ziffern — "2.5" und "1.25" bleiben Dezimalzahlen.
    .replace(/\b(\d{1,3})((?:\.\d{3})+)(?![\d,.])/g, (_m, kopf: string, gruppen: string) => kopf + gruppen.replace(/\./g, ''))
    // Ausgeschriebene Rechenwoerter. Ohne sie faellt schon "Was ist 3 mal 4?"
    // durch die deterministische Pruefung und landet beim Modell — genau die
    // Klasse Aufgabe, bei der Nachrechnen verlaesslicher und kostenlos ist.
    // Nur zwischen zwei Ziffern ersetzt, damit "drei Mal so viel" oder
    // "durch die Mitte" nicht faelschlich zu einem Term werden.
    // "geteilt durch" muss vor "durch" stehen.
    .replace(/(\d)\s*geteilt\s+durch\s*(?=\d)/gi, '$1/')
    .replace(/(\d)\s*durch\s*(?=\d)/gi, '$1/')
    .replace(/(\d)\s*mal\s*(?=\d)/gi, '$1*')
    .replace(/(\d)\s*plus\s*(?=\d)/gi, '$1+')
    .replace(/(\d)\s*minus\s*(?=\d)/gi, '$1-')
    // · × ÷ sind eindeutig Rechenzeichen und werden immer ersetzt.
    .replace(/[·×✕]/g, '*')
    .replace(/÷/g, '/')
    // "x" und ":" dagegen NUR zwischen zwei Ziffern. Frueher wurden sie
    // unbedingt ersetzt, mit zwei Folgen:
    //   "Aufgabe 3: 4 + 5" wurde zu "Aufgabe 3/ 4 + 5" und ergab 5,75 statt 9
    //   — ein falsches deterministisches Urteil, das dem Modell vorgeht.
    //   "3 * (4 + x)" wurde zu "3 * (4 + *)" und damit unlesbar.
    .replace(/(\d)\s*x\s*(?=\d)/gi, '$1*')
    // Beim Doppelpunkt entscheidet das Leerzeichen DAVOR: "144 : 12" ist eine
    // Division, "Aufgabe 3: 4 + 5" eine Aufzaehlung. Fehlt das Leerzeichen,
    // bleibt der Doppelpunkt stehen und der Ausdruck beginnt erst dahinter.
    .replace(/(\d)\s+:\s*(?=\d)/g, '$1/')
    .replace(/(\d)\s*,\s*(\d)/g, '$1.$2')
    .replace(/\s+/g, ' ')
    .trim();
}

// Kein ":" in der Zeichenklasse: Eine echte Division ist zu diesem Zeitpunkt
// bereits zu "/" normalisiert. Bliebe ":" hier drin, wuerde der Ausdruck in
// "Aufgabe 3: 4 + 5" bei der 3 beginnen — `berechne` lehnte das zwar ab,
// aber damit ginge auch die auswertbare Rechnung "4 + 5" verloren.
const EXPRESSION_RE = /(-?\d+(?:[.,]\d+)?(?:\s*[+\-*/·×÷]\s*\(?-?\d+(?:[.,]\d+)?\)?)+)/;

/**
 * Rechnet + - * / mit Klammern aus; null bei allem anderen. Bis 30.12.2026 mit mathjs 13.2.0 von esm.sh:
 * ein halbes Megabyte für vier Rechenarten und mit bekannten Lücken in `evaluate` (GHSA-29qv-4j9f-fjw5).
 */
export function berechne(ausdruck: string): number | null {
  const teile = ausdruck.match(/\d+(?:\.\d+)?|\S/g) ?? [];
  let i = 0;
  const faktor = (): number => {
    const t = teile[i++];
    if (t === '-') return -faktor();
    if (t === '+') return faktor();
    if (t !== '(') return Number(t ?? NaN);
    const wert = summe();
    return teile[i++] === ')' ? wert : NaN;
  };
  const produkt = (): number => {
    let wert = faktor();
    while (teile[i] === '*' || teile[i] === '/') wert = teile[i++] === '*' ? wert * faktor() : wert / faktor();
    return wert;
  };
  const summe = (): number => {
    let wert = produkt();
    while (teile[i] === '+' || teile[i] === '-') wert = teile[i++] === '+' ? wert + produkt() : wert - produkt();
    return wert;
  };
  try {
    const ergebnis = summe();
    return i === teile.length && Number.isFinite(ergebnis) ? ergebnis : null;
  } catch {
    return null; // zu tief verschachtelt
  }
}

function compare(expected: number, answer: { value: number; unit: string | null }, reason: string, questionUnit?: string | null): MathValidationResult {
  let expectedValue = expected;
  let answerValue = answer.value;

  if (answer.unit && questionUnit) {
    const a = toBase(answer.value, answer.unit);
    const q = toBase(expected, questionUnit);
    if (a.dim && q.dim && a.dim === q.dim) {
      answerValue = a.value;
      expectedValue = q.value;
    } else if (answer.unit !== questionUnit) {
      return { applicable: true, valid: false, expected: `${expected} ${questionUnit}`, reason: 'unit_mismatch' };
    }
  }

  const tolerance = Math.max(1e-6, Math.abs(expectedValue) * 1e-9);
  return {
    applicable: true,
    valid: Math.abs(answerValue - expectedValue) <= tolerance,
    expected: String(Math.round(expected * 1e6) / 1e6),
    reason,
  };
}

/**
 * Validate the stated answer of a math question deterministically.
 * Returns `applicable: false` when no supported pattern matched.
 */
export function validateMath(question: string, statedAnswer: string): MathValidationResult {
  if (!question || statedAnswer === undefined || statedAnswer === null) {
    return NOT_APPLICABLE('empty_input');
  }

  const answer = parseValueWithUnit(String(statedAnswer));
  if (!answer) return NOT_APPLICABLE('answer_not_numeric');

  // Zahlen mit Leerzeichen als Tausendertrenner ("1 000 000") sind nicht
  // eindeutig von einer Aufzaehlung ("12 345 678 sortieren") zu trennen.
  // Im Zweifel entscheidet das Modell, nicht der Taschenrechner.
  if (/(?<!\d)\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)/.test(question)) {
    return NOT_APPLICABLE('space_grouped_number');
  }

  const q = normalizeExpression(question);
  // Mehr Zahlen, als ein Muster verbraucht, heisst: Textaufgabe mit weiteren
  // Schritten ("6 Kisten zu je 6 Euro, bezahlt mit 50 Euro"). Das Muster
  // wuerde nur den ersten Schritt nachrechnen und die richtige Antwort
  // verwerfen.
  const zahlen = q.match(/\d+(?:[.,]\d+)?/g) ?? [];

  // ── 1) Prozent: "20 % von 80" / "Wie viel sind 15% von 60?" ──
  const pct = q.match(/(-?\d+(?:\.\d+)?)\s*%\s*von\s*(-?\d+(?:\.\d+)?)/i);
  if (pct) {
    if (zahlen.length > 2) return NOT_APPLICABLE('more_numbers_than_pattern');
    const expected = (Number(pct[1]) / 100) * Number(pct[2]);
    return compare(expected, answer, 'percent_of');
  }

  // ── 2) "zu je": "6 Kisten zu je 12 Äpfeln" ──
  const perEach = q.match(/(-?\d+(?:\.\d+)?)\s*[^\d]{0,30}?\bzu\s+je\b\s*(-?\d+(?:\.\d+)?)/i);
  if (perEach) {
    if (zahlen.length > 2) return NOT_APPLICABLE('more_numbers_than_pattern');
    const expected = Number(perEach[1]) * Number(perEach[2]);
    return compare(expected, answer, 'per_each_product');
  }

  // ── 3) Einheiten-Umrechnung: "Wie viel cm sind 3 m?" ──
  const conversion = q.match(/wie\s*viele?\s*([a-zA-Zä€]{1,4})\s*(?:sind|ist|ergibt|entsprechen)\s*(-?\d+(?:\.\d+)?)\s*([a-zA-Zä€]{1,4})/i);
  if (conversion) {
    const targetUnit = conversion[1].toLowerCase();
    const from = toBase(Number(conversion[2]), conversion[3].toLowerCase());
    const target = UNIT_FACTORS[targetUnit];
    if (target && from.dim === target.dim) {
      const expected = from.value / target.factor;
      return compare(expected, answer, 'unit_conversion');
    }
    return NOT_APPLICABLE('unknown_units');
  }

  // ── 4) Rechenausdruck: "12 + 7", "Berechne 3 · 4 + 2" ──
  //
  // Vorher eine Sperre: Steht in der Aufgabe noch eine Variable, ist ein
  // gefundener Ausdruck nur ein Bruchstueck einer algebraischen Aussage.
  // "Berechne 2 x 3 + x fuer x = 4" enthaelt "2*3", das Ergebnis ist aber 10
  // und nicht 6. Solche Aufgaben gehoeren zum Modell, nicht zum Taschenrechner.
  if (/(^|[^A-Za-zÄÖÜäöüß])[xy]([^A-Za-zÄÖÜäöüß]|$)/.test(q)) {
    return NOT_APPLICABLE('contains_variable');
  }

  const expr = q.match(EXPRESSION_RE);
  // Ein Schraegstrich im Aufgabentext ist fast immer ein Bruch ("2/5 der
  // Aepfel", "Zaehler von 3/7"), keine Rechenaufgabe. Bisher wurde er als
  // Division gerechnet und die richtige Antwort verworfen. Divisionen, die
  // mit ":" oder "geteilt durch" geschrieben sind, betrifft das nicht — sie
  // stehen erst nach normalizeExpression als "/" da.
  if (expr && expr[1].includes('/') && /\d\s*\/\s*\d/.test(question)) {
    return NOT_APPLICABLE('fraction_notation');
  }
  if (expr) {
    const value = berechne(expr[1]);
    if (value !== null) {
      // Take a trailing unit from the question if present, e.g. "3 m + 2 m = ? m"
      const unitInQuestion = q.match(/\d\s*(mm|cm|dm|km|kg|mg|ml|cl|min|std|sek|[mgltsh€])\b/i);
      return compare(value, answer, 'arithmetic_expression', unitInQuestion ? unitInQuestion[1].toLowerCase() : null);
    }
  }

  return NOT_APPLICABLE('no_pattern_matched');
}
