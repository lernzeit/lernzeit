/**
 * Zustand der KI-Anbieter aus den letzten ECHTEN Aufrufen (ai_model_metrics), ohne
 * eigenen Testaufruf. Ein hinterlegter Schlüssel sagt nichts: Gemini war im Adminbereich
 * wochenlang grün, obwohl Google jede Anfrage ablehnte (402).
 */
export interface KiAufruf {
  success: boolean;
  status_code: number | null;
  latency_ms: number | null;
  created_at: string;
}

export interface KiStand {
  status: 'online' | 'error' | 'offline' | 'unbekannt';
  detail: string;
  responseTime?: number;
  letzterAufruf?: string;
}

export const KI_ANBIETER = [
  { id: 'gemini_direct', name: 'Gemini' },
  { id: 'openrouter', name: 'OpenRouter' },
  { id: 'privatemode', name: 'Privatemode (Notweg)' },
] as const;

/** So viele Aufrufe je Anbieter zählen, höchstens so alt. */
export const KI_AUFRUFE = 10;
export const KI_TAGE = 30;

const GRUENDE: Record<number, string> = {
  401: 'Schlüssel nicht anerkannt',
  402: 'Guthaben aufgebraucht',
  403: 'Zugriff verweigert',
  429: 'Zu viele Anfragen',
};

const grund = (code: number | null) => {
  if (!code) return 'keine Antwort';
  return GRUENDE[code] ? `${GRUENDE[code]} (Fehler ${code})` : `Fehler ${code}`;
};

/** `aufrufe`: neueste zuerst. */
export function kiStand(aufrufe: KiAufruf[]): KiStand {
  if (aufrufe.length === 0) return { status: 'unbekannt', detail: `Keine Aufrufe in den letzten ${KI_TAGE} Tagen` };
  const geklappt = aufrufe.filter((a) => a.success);
  const fehler = aufrufe.find((a) => !a.success);
  const zaehlung = aufrufe.length === 1
    ? (fehler ? 'Der letzte Aufruf ist gescheitert' : 'Der letzte Aufruf hat geklappt')
    : `${geklappt.length} von ${aufrufe.length} Aufrufen erfolgreich`;
  const zeiten = geklappt.map((a) => a.latency_ms).filter((ms): ms is number => typeof ms === 'number').sort((a, b) => a - b);
  return {
    status: !fehler ? 'online' : geklappt.length === 0 ? 'offline' : 'error',
    detail: fehler ? `${zaehlung}: ${grund(fehler.status_code)}` : zaehlung,
    responseTime: zeiten.length ? zeiten[Math.floor(zeiten.length / 2)] : undefined,
    letzterAufruf: aufrufe[0].created_at,
  };
}
