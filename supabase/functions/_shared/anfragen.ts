// Bildschirmzeit-Anfragen für Familien mit zwei Elternteilen. Wortgleich in src/lib/ und supabase/functions/_shared/.

export interface Anfrage {
  child_id: string;
  parent_id: string;
  requested_minutes: number;
  request_message?: string | null;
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
