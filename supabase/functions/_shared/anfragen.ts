// Bildschirmzeit-Anfragen für Familien mit zwei Elternteilen. Wortgleich in src/lib/ und supabase/functions/_shared/.

export interface Anfrage {
  child_id: string;
  parent_id: string;
  requested_minutes: number;
  request_message?: string | null;
  /** gesetzt, wenn die Anfrage aus einer Abmachung entstand */
  abmachung_id?: string | null;
  status: string;
  created_at: string;
}

/** So dicht hintereinander schickte die App dieselbe Anfrage an jedes Elternteil. */
const ZWILLING_MS = 5000;

/**
 * Bis 30.12.2026 legte jede Anfrage je Elternteil eine eigene Zeile an. Genehmigte eines, blieb die andere für immer
 * offen. Solche Zwillinge werden hier eine Anfrage: genehmigt, sobald eine genehmigt ist, abgelehnt nur, wenn alle
 * abgelehnt sind. Angezeigt wird die genehmigte Zeile, sonst die eigene.
 */
export function zusammenfassen<A extends Anfrage>(anfragen: A[], eltern: string): A[] {
  const gruppen: A[][] = [];
  const zeit = (a: A) => new Date(a.created_at).getTime();
  for (const a of anfragen) {
    const gruppe = gruppen.find((g) =>
      g[0].child_id === a.child_id && g[0].requested_minutes === a.requested_minutes &&
      (g[0].request_message ?? '') === (a.request_message ?? '') &&
      (g[0].abmachung_id ?? null) === (a.abmachung_id ?? null) &&
      Math.abs(zeit(g[0]) - zeit(a)) <= ZWILLING_MS && !g.some((b) => b.parent_id === a.parent_id));
    if (gruppe) gruppe.push(a);
    else gruppen.push([a]);
  }
  return gruppen.map((g) => {
    const genehmigt = g.find((a) => a.status === 'approved');
    if (genehmigt) return genehmigt;
    const offen = g.filter((a) => a.status === 'pending');
    const wahl = offen.length ? offen : g;
    return wahl.find((a) => a.parent_id === eltern) ?? wahl[0];
  });
}

/**
 * Minuten aus heute erledigten Abmachungen („20 Minuten lesen“, offen oder genehmigt). Sie kommen zu den erlernten dazu, weil
 * dieselbe Anfrage sie wieder abzieht: Abgemachtes belegt die Tagesobergrenze, nimmt aber nichts von der erlernten Zeit weg.
 */
export function abgemachteMinuten(heute: { requested_minutes?: number | null; status?: string | null; abmachung_id?: string | null }[]): number {
  return heute.filter((a) => a.abmachung_id && (a.status === 'pending' || a.status === 'approved'))
    .reduce((summe, a) => summe + (Number(a.requested_minutes) || 0), 0);
}
