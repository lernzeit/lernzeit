/**
 * Liest die Antwort der KI fuer `ai-explain` (29.12.2026).
 *
 * Erwartet wird {"verdict", "verifiedCorrectAnswer", "explanation"}. Kam das JSON abgeschnitten oder ohne Erklaerung an,
 * zeigte die App dem Kind bis dahin den Rohtext samt Klammern (3 Faelle im Protokoll `answer_verdicts`).
 */
const URTEILE = ['stated_correct', 'user_correct', 'both_correct', 'both_wrong', 'unclear'];

export interface GeleseneErklaerung {
  verdict: string | null;
  loesung: string | null;
  /** null = nichts Lesbares dabei, die Funktion nimmt dann ihren Ersatztext */
  text: string | null;
}

export function leseErklaerung(roh: string): GeleseneErklaerung {
  const inhalt = roh.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  const urteil = (v: unknown) => (typeof v === 'string' && URTEILE.includes(v) ? v : null);
  try {
    const p = JSON.parse(inhalt);
    if (p && typeof p === 'object' && !Array.isArray(p)) {
      const l = p.verifiedCorrectAnswer;
      return {
        verdict: urteil(p.verdict),
        loesung: typeof l === 'string' || typeof l === 'number' ? String(l) : null,
        text: typeof p.explanation === 'string' && p.explanation.trim() ? p.explanation.trim() : null,
      };
    }
    return { verdict: null, loesung: null, text: null };
  } catch { /* unten */ }

  // Kein JSON: Die KI hat einfach geschrieben, das darf das Kind lesen
  if (!/^[{[]/.test(inhalt)) return { verdict: null, loesung: null, text: inhalt || null };

  // Abgeschnittenes JSON: nur die vollstaendigen Saetze der Erklaerung retten
  const feld = (name: string) => inhalt.match(new RegExp(`"${name}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)`))?.[1];
  let text: string | null = null;
  try {
    const teil = feld('explanation');
    const ganz = teil ? String(JSON.parse(`"${teil}"`)) : '';
    text = ganz.match(/^[\s\S]*[.!?](?=\s|$)/)?.[0]?.trim() || null;
  } catch { /* nicht lesbar */ }
  return { verdict: urteil(feld('verdict')), loesung: null, text };
}
