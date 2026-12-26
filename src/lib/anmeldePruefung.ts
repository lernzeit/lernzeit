/**
 * Eine gemeinsame Anmeldeprüfung für alle Bausteine einer Seite (26.12.2026).
 *
 * `useAuth()` läuft je Komponente, beim Öffnen der Eltern-Seite rund 15-mal. Jede fragte
 * den Server selbst (`auth.getUser()`), und supabase-js lässt diese Anfragen in sicheren
 * Umgebungen (HTTPS) nur NACHEINANDER zu; alle Datenabfragen warten mit. Bei 0,9 s je
 * Anfrage endete das in „Profil nicht verfügbar“. Jetzt teilen sich alle das Ergebnis.
 */
export function gemeinsamePruefung<T extends { error: unknown }>(
  pruefen: () => Promise<T>,
  gueltigMs = 30_000,
  jetzt: () => number = Date.now,
) {
  let letzte: { sitzung: string; ab: number; antwort: Promise<T> } | null = null;
  return (sitzung: string): Promise<T> => {
    if (letzte && letzte.sitzung === sitzung && jetzt() - letzte.ab < gueltigMs) return letzte.antwort;
    const eintrag = { sitzung, ab: jetzt(), antwort: pruefen() };
    letzte = eintrag;
    // Fehler nie merken: Der nächste Versuch fragt wieder den Server
    const vergessen = () => { if (letzte === eintrag) letzte = null; };
    eintrag.antwort.then((a) => { if (a.error) vergessen(); }, vergessen);
    return eintrag.antwort;
  };
}
