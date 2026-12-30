/**
 * Liest Laufzeit und Kündigung aus einem Stripe-Abo.
 *
 * Seit der API-Version 2025-03-31.basil stehen `current_period_start` und
 * `current_period_end` nicht mehr am Abo, sondern an jedem Abo-Posten
 * (`items.data[].current_period_*`). check-subscription las sie bis zum
 * 25.09.2026 am Abo — und bekam immer `undefined`. Darum war das
 * Laufzeitende in der Datenbank bei jedem Abo leer, und die App konnte
 * Eltern nie sagen, bis wann ihr Abo läuft.
 *
 * Eine Kündigung zum Laufzeitende ändert den Status NICHT: Stripe meldet
 * bis zum letzten Tag `active`. Erkennbar ist sie nur an `cancel_at` oder
 * `cancel_at_period_end`. Welches der beiden Stripe setzt, hängt davon ab,
 * wie gekündigt wurde (Kundenportal, Dashboard, API) — darum beide.
 */

/** Der Ausschnitt eines Stripe-Abos, den diese Datei braucht. */
export interface StripeAboAusschnitt {
  status: string;
  cancel_at?: number | null;
  cancel_at_period_end?: boolean | null;
  trial_end?: number | null;
  /** Wann das Abo bei Stripe angelegt wurde. */
  start_date?: number | null;
  /** Nur bis API-Version 2025-02-24.acacia am Abo selbst. */
  current_period_start?: number | null;
  current_period_end?: number | null;
  items: {
    data: Array<{
      current_period_start?: number | null;
      current_period_end?: number | null;
    }>;
  };
}

export interface AboZeiten {
  periodeStart: string | null;
  periodeEnde: string | null;
  /** Gesetzt, wenn gekündigt ist, das Abo aber noch läuft: der letzte Tag. */
  kuendigungZum: string | null;
  /**
   * Seit wann bezahlt wird — der Tag des Kaufs. Nur bei `active`; ein Abo in
   * einer Stripe-Testphase ist noch kein Kauf. Endete vorher eine
   * Stripe-Testphase, zählt deren Ende, nicht der Tag der Anlage.
   */
  bezahltSeit: string | null;
}

const alsIso = (sekunden: number | null | undefined): string | null =>
  typeof sekunden === 'number' && Number.isFinite(sekunden) && sekunden > 0
    ? new Date(sekunden * 1000).toISOString()
    : null;

export function aboZeiten(abo: StripeAboAusschnitt): AboZeiten {
  const posten = abo.items?.data ?? [];

  // Mehrere Posten können verschiedene Enden haben; es zählt das früheste —
  // ab da ist mindestens ein Teil nicht mehr bezahlt.
  const enden = posten
    .map((p) => p.current_period_end)
    .filter((e): e is number => typeof e === 'number' && e > 0);
  const starts = posten
    .map((p) => p.current_period_start)
    .filter((s): s is number => typeof s === 'number' && s > 0);

  const ende = enden.length ? Math.min(...enden) : abo.current_period_end ?? null;
  const start = starts.length ? Math.max(...starts) : abo.current_period_start ?? null;

  let kuendigung: number | null = null;
  if (typeof abo.cancel_at === 'number' && abo.cancel_at > 0) kuendigung = abo.cancel_at;
  else if (abo.cancel_at_period_end) kuendigung = ende;

  let bezahlt: number | null = null;
  if (abo.status === 'active') {
    bezahlt = typeof abo.trial_end === 'number' && abo.trial_end > 0
      ? abo.trial_end
      : abo.start_date ?? null;
  }

  return {
    periodeStart: alsIso(start),
    periodeEnde: alsIso(ende),
    kuendigungZum: alsIso(kuendigung),
    bezahltSeit: alsIso(bezahlt),
  };
}

/** Zugang geben `active` und `trialing`. */
const MIT_ZUGANG = ['active', 'trialing'];

/**
 * Das Abo, das Zugang gibt: `active` vor `trialing`, sonst keins. Mit `status` die gewünschten in dieser Reihenfolge.
 * Eine Liste statt zweier Abfragen je Status — spart einen Stripe-Aufruf.
 */
export function zugangsAbo<T extends { status: string }>(abos: T[], status: string[] = MIT_ZUGANG): T | null {
  for (const s of status) {
    const abo = abos.find((a) => a.status === s);
    if (abo) return abo;
  }
  return null;
}

/** Läuft das Abo und verlängert es sich? Gekündigte laufen nur noch aus. */
export const verlaengertSich = (abo: Pick<StripeAboAusschnitt, 'cancel_at' | 'cancel_at_period_end'>): boolean =>
  !abo.cancel_at && !abo.cancel_at_period_end;

/** Das Wenige von Stripe, das `kundeMitAbo` braucht (im Test ein Nachbau). */
interface StripeLesen<A> {
  customers: { list(p: { email: string; limit: number }): PromiseLike<{ data: Array<{ id: string }> }> };
  subscriptions: { list(p: { customer: string; status: 'all'; limit: number }): PromiseLike<{ data: A[] }> };
}

/**
 * Stripe-Kunde und laufendes Abo eines Elternteils (30.12.2026).
 *
 * Zuerst der Kunde aus unserer Tabelle, dann alle mit der E-Mail des Kontos. Nur über die E-Mail ging es schief,
 * sobald sie bei Stripe oder LernZeit geändert war (Abo „weg“, Zahlung lief weiter) oder zwei Kunden mit derselben
 * E-Mail existierten: Geprüft wurde nur der erste. `zaehlt` lässt nur bestimmte Abos gelten, z. B. `verlaengertSich`.
 */
export async function kundeMitAbo<A extends { status: string }>(
  stripe: StripeLesen<A>,
  wer: { kunde?: string | null; email?: string | null },
  status?: string[],
  zaehlt: (abo: A) => boolean = () => true,
): Promise<{ kunde: string | null; abo: A | null }> {
  const aboVon = async (customer: string): Promise<A | null> => {
    try {
      return zugangsAbo((await stripe.subscriptions.list({ customer, status: 'all', limit: 10 })).data.filter(zaehlt), status);
    } catch (e) {
      // Gemerkter Kunde existiert bei Stripe nicht (mehr)
      if ((e as { code?: string } | null)?.code === 'resource_missing') return null;
      throw e;
    }
  };

  if (wer.kunde) {
    const abo = await aboVon(wer.kunde);
    if (abo) return { kunde: wer.kunde, abo };
  }
  const gefunden = wer.email ? (await stripe.customers.list({ email: wer.email, limit: 5 })).data.map((k) => k.id) : [];
  for (const kunde of gefunden) {
    if (kunde === wer.kunde) continue;
    const abo = await aboVon(kunde);
    if (abo) return { kunde, abo };
  }
  return { kunde: gefunden[0] ?? wer.kunde ?? null, abo: null };
}
