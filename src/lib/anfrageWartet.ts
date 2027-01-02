import { useEffect, useState } from 'react';

/** Ab dann heißt es beim Kind „Noch keine Antwort“; gleichzeitig erinnert der Server die Eltern (anfragen_erinnern). */
export const OHNE_ANTWORT_MS = 45 * 60_000;

export const OHNE_ANTWORT_TEXT = 'Noch keine Antwort. Frag deine Eltern am besten direkt.';

/** Wartet eine dieser offenen Anfragen schon 45 Minuten? */
export const ohneAntwort = (gestellt: string[], jetzt: number): boolean =>
  gestellt.some((zeit) => jetzt - Date.parse(zeit) >= OHNE_ANTWORT_MS);

/** Wie ohneAntwort, wechselt aber von selbst, solange die Seite offen ist. */
export function useOhneAntwort(gestellt: string[]): boolean {
  const [jetzt, setJetzt] = useState(() => Date.now());
  const wartet = gestellt.length > 0 && !ohneAntwort(gestellt, jetzt);
  useEffect(() => {
    if (!wartet) return;
    setJetzt(Date.now());
    const takt = setInterval(() => setJetzt(Date.now()), 30_000);
    return () => clearInterval(takt);
  }, [wartet]);
  return ohneAntwort(gestellt, jetzt);
}
