/**
 * Guthaben je KI-Anbieter. Regel: Ein Betrag steht nur da, wenn der Anbieter ihn
 * selbst liefert; sonst null und ein kurzer Hinweis. Nichts wird geschätzt.
 */
export interface AnbieterGuthaben {
  anbieter: 'openrouter' | 'gemini_direct' | 'privatemode';
  guthaben_usd: number | null;
  hinweis: string | null;
}

export const HINWEIS_GEMINI = 'Google bietet keine Abfrage an. Stand in Google AI Studio unter „Billing“.';
export const HINWEIS_PRIVATEMODE = 'Keine Abfrage dokumentiert. Stand im Privatemode-Portal unter „Billing“.';

const openrouter = (guthaben_usd: number | null, hinweis: string | null): AnbieterGuthaben =>
  ({ anbieter: 'openrouter', guthaben_usd, hinweis });

/** Antwort von GET /api/v1/credits: { data: { total_credits, total_usage } } in US-Dollar. */
export function deuteOpenRouter(status: number, antwort: unknown): AnbieterGuthaben {
  if (status === 401) return openrouter(null, 'OpenRouter erkennt den hinterlegten Schlüssel nicht an.');
  if (status === 403) {
    return openrouter(null, 'Der Schlüssel darf den Kontostand nicht lesen. Dafür braucht es einen Verwaltungsschlüssel (OPENROUTER_MANAGEMENT_KEY).');
  }
  if (status !== 200) return openrouter(null, 'OpenRouter hat den Kontostand gerade nicht geliefert.');
  const daten = (antwort as { data?: { total_credits?: unknown; total_usage?: unknown } } | null)?.data;
  const gekauft = daten?.total_credits;
  const verbraucht = daten?.total_usage;
  if (typeof gekauft !== 'number' || typeof verbraucht !== 'number' || !Number.isFinite(gekauft - verbraucht)) {
    return openrouter(null, 'OpenRouter hat eine unerwartete Antwort geschickt.');
  }
  return openrouter(Math.round((gekauft - verbraucht) * 100) / 100, null);
}

export async function holeOpenRouter(schluessel: string | undefined, holen: typeof fetch = fetch): Promise<AnbieterGuthaben> {
  if (!schluessel) return openrouter(null, 'Kein Schlüssel für OpenRouter hinterlegt.');
  try {
    const r = await holen('https://openrouter.ai/api/v1/credits', {
      headers: { Authorization: `Bearer ${schluessel}` },
      signal: AbortSignal.timeout(8000),
    });
    return deuteOpenRouter(r.status, await r.json().catch(() => null));
  } catch {
    return openrouter(null, 'OpenRouter ist gerade nicht erreichbar.');
  }
}
