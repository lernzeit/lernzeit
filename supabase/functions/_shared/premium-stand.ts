/**
 * Gilt Premium laut eigener Tabelle `subscriptions`? Dort stehen Testphase, Geschenkmonate und Käufe aus dem App Store
 * und von Google Play (`revenuecat-webhook`); Web-Abos fragt `check-subscription` bei Stripe ab.
 *
 * Verlängerungen meldet RevenueCat oft erst Stunden nach dem Ende des alten Zeitraums (8 von 9 kamen 3 bis 4 Stunden,
 * ein Ablauf 7 Stunden später). Bis zum 30.12.2026 galt das Abo dazwischen als abgelaufen: Wer in dieser Zeit die App
 * öffnete, wurde herabgestuft, und alle Regeln der Kinder sprangen auf den Standard. Deshalb die Frist – nur für
 * Store-Abos, die sich verlängern. Kündigung und Ablauf setzen `cancel_at`, dann gilt das Ende genau.
 */
export const FRIST_VERLAENGERUNG_MS = 3 * 24 * 60 * 60 * 1000;

export interface AboZeile {
  plan: string;
  status: string;
  quelle: string | null;
  trial_end: string | null;
  cancel_at: string | null;
}

export function premiumLautTabelle(z: AboZeile | null | undefined, jetzt = Date.now()): boolean {
  if (!z || z.plan !== 'premium' || z.status === 'canceled' || !z.trial_end) return false;
  const frist = z.quelle === 'revenuecat' && !z.cancel_at ? FRIST_VERLAENGERUNG_MS : 0;
  return Date.parse(z.trial_end) + frist > jetzt;
}
