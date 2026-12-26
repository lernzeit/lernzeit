/**
 * Preise, die create-checkout verkaufen darf (26.12.2026). Der Aufrufer waehlt nur zwischen ihnen;
 * jeder andere Preis aus dem Stripe-Konto wird abgelehnt. Gleich halten mit src/config/pricing.ts.
 */
export const MONATSPREIS = 'price_1Ts1oYH54M7FMLTcAtI2CuNB';
export const JAHRESPREIS = 'price_1Ts2FAH54M7FMLTcrmJ1dKWi';

/** Preis fuer den Checkout; ohne Angabe der Monatspreis, null = nicht erlaubt. */
export function erlaubterPreis(gewuenscht: unknown): string | null {
  if (gewuenscht === undefined || gewuenscht === null || gewuenscht === '') return MONATSPREIS;
  return gewuenscht === MONATSPREIS || gewuenscht === JAHRESPREIS ? gewuenscht : null;
}
