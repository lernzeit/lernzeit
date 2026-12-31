/**
 * Erinnerungen an Eltern, deren Kind noch nicht verbunden ist (send-push, stündlich).
 *
 * Stufe 1 und 2: Konto ohne Kind nach 24 und 72 Stunden („Schick den Einladungslink“).
 * Stufe 3 (31.12.2026): Einladung geteilt, aber 24 Stunden später nicht eingelöst. Höchstens einmal je Elternteil, und wer
 * schon geteilt hat, bekommt Stufe 1 und 2 nicht mehr: Beide fordern zu etwas auf, das er getan hat.
 */
export const EINLADUNG_STUFE = 3;
export const EINLADUNG_TEXT = {
  title: 'Kind verbinden',
  message: 'Hat die Einladung geklappt? Hier kannst du sie noch einmal senden.',
};
const STUNDE = 3_600_000;

export interface OffeneEinladung {
  parent_id: string;
  geteilt_am: string | null;
  expires_at: string;
}

/**
 * Eltern, die jetzt Stufe 3 bekommen: geteilt vor mindestens 24 Stunden, noch gültig, seitdem kein Kind verbunden
 * (`verbunden`: Zeitpunkte der Verknüpfungen je Elternteil), noch nie so erinnert. Nur zwischen 8 und 20 Uhr.
 */
export function einladungErinnern(
  einladungen: OffeneEinladung[],
  verbunden: Array<{ parent_id: string; created_at: string | null }>,
  schonErinnert: Set<string>,
  jetzt: number,
  stundeBerlin: number,
): string[] {
  if (stundeBerlin < 8 || stundeBerlin >= 20) return [];
  const faellig = einladungen.filter((e) => {
    if (!e.geteilt_am || schonErinnert.has(e.parent_id)) return false;
    const geteilt = Date.parse(e.geteilt_am);
    if (jetzt - geteilt < 24 * STUNDE || Date.parse(e.expires_at) <= jetzt) return false;
    return !verbunden.some((v) => v.parent_id === e.parent_id && Date.parse(v.created_at ?? '') >= geteilt);
  });
  return [...new Set(faellig.map((e) => e.parent_id))];
}

/** Stufe 1 oder 2 für ein Konto ohne Kind, sonst null. `geteilt`: offene Einladung verschickt oder Stufe 3 bekommen. */
export function stufeOhneKind(alterStunden: number, gesendet: { stufe1: boolean; stufe2: boolean }, geteilt: boolean): 1 | 2 | null {
  if (geteilt || alterStunden < 24) return null;
  if (!gesendet.stufe1) return 1;
  return alterStunden >= 72 && !gesendet.stufe2 ? 2 : null;
}
