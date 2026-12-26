/**
 * Wie viele Fragen die Vorproduktion je Klasse und Fach anlegt und in welcher Reihenfolge.
 *
 * Französisch wird ausgebaut (Wunsch des Betreibers, 26.12.2026): Klasse 7 zuerst auf 200, dann die übrigen
 * Klassen auf 100. Jeder dritte Platz eines Laufs bleibt für andere Fächer unter dem Mindestvorrat.
 */
export const MINDESTVORRAT = 20;
const FRANZOESISCH_KLASSE_7 = 200;
const FRANZOESISCH_SONST = 100;

export interface Vorrat { grade: number; subject: string; currentCount: number }
/** `slot` steuert Fragetyp und Schwierigkeit und läuft je Klasse/Fach über alle Läufe weiter. */
export interface Auftrag { grade: number; subject: string; slot: number }

export function vorratsZiel(subject: string, grade: number): number {
  if (subject !== 'french') return MINDESTVORRAT;
  return grade === 7 ? FRANZOESISCH_KLASSE_7 : FRANZOESISCH_SONST;
}

export function planeLauf(vorrat: Vorrat[], anzahl: number): Auftrag[] {
  const stand = vorrat.map((v) => ({ ...v, ziel: vorratsZiel(v.subject, v.grade) }));
  const naechster = (franzoesisch: boolean) => {
    const offen = stand.filter((s) => (s.subject === 'french') === franzoesisch && s.currentCount < s.ziel);
    if (franzoesisch) {
      const klasse7 = offen.find((s) => s.grade === 7);
      if (klasse7) return klasse7;
    }
    return offen.sort((a, b) => a.currentCount - b.currentCount)[0];
  };

  const plan: Auftrag[] = [];
  while (plan.length < anzahl) {
    const zuerstFranzoesisch = plan.length % 3 !== 2;
    const s = naechster(zuerstFranzoesisch) ?? naechster(!zuerstFranzoesisch);
    if (!s) break;
    plan.push({ grade: s.grade, subject: s.subject, slot: s.currentCount });
    s.currentCount++;
  }
  return plan;
}

/**
 * Vergleichstext einer Frage. Bei Lückentexten steht der Satz in `task`; die Anweisung allein
 * („Setze die passende Form von avoir ein“) wiederholt sich zu Recht.
 */
export function fragenText(questionText: string, task?: unknown): string {
  const satz = typeof task === 'string' ? task.trim() : '';
  return satz ? `${questionText.trim()} | ${satz}` : questionText.trim();
}
