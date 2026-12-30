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

/**
 * Regeln, die nur mit Premium einstellbar sind, und ihr Standard. Endet Premium, gelten wieder diese Werte.
 * Dieselbe Liste schützt der Trigger `kind_einstellungen_absichern` in der Datenbank (Test vergleicht beide).
 */
export const REGELN_OHNE_PREMIUM = {
  weekday_max_minutes: 30,
  weekend_max_minutes: 60,
  screen_time_base_minutes: 30,
  freiminuten_wochenende: null,
  math_seconds_per_task: 30,
  german_seconds_per_task: 30,
  english_seconds_per_task: 30,
  geography_seconds_per_task: 30,
  history_seconds_per_task: 30,
  physics_seconds_per_task: 30,
  biology_seconds_per_task: 30,
  chemistry_seconds_per_task: 30,
  latin_seconds_per_task: 30,
  science_seconds_per_task: 30,
  french_seconds_per_task: 30,
};
