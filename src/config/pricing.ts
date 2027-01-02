// Stripe Price IDs for LernZeit Premium
// These must match the prices configured in the Stripe Dashboard.
// Monthly: 2,99 €/Monat | Yearly: 29,99 €/Jahr
export const STRIPE_MONTHLY_PRICE_ID = 'price_1Ts1oYH54M7FMLTcAtI2CuNB';

// Produkt "LernZeit Premium (Jährlich)" – 29,99 €/Jahr
export const STRIPE_YEARLY_PRICE_ID = 'price_1Ts2FAH54M7FMLTcrmJ1dKWi';

// Anzeigetexte fuer die Web-Oberflaeche. Im Web wird ueber Stripe Checkout
// abgerechnet, NICHT ueber RevenueCat — der angezeigte Preis muss deshalb aus
// derselben Quelle stammen wie die Belastung. Aendert sich der Preis in
// Stripe, gehoert er hier mit geaendert.
export const STRIPE_MONTHLY_PRICE_LABEL = '2,99 €';
export const STRIPE_YEARLY_PRICE_LABEL = '29,99 €';

/**
 * Was Premium enthält: die eine Liste für den Reiter „Abo“, das Kauffenster
 * und das Willkommensfenster. Nur nennen, was ohne Premium wirklich gesperrt
 * ist. Fächer und Klassenstufen sind kostenlos.
 */
export const PREMIUM_VORTEILE = [
  'KI-Lernplan für Klassenarbeiten, auch aus Fotos',
  'Eigene Tageslimits und Freiminuten für jedes Kind',
  'Zeit pro richtiger Aufgabe je Fach festlegen',
  'Beliebig viele Abmachungen („20 Minuten lesen“) statt einer',
  'Fächer ausblenden und Schwerpunkte setzen',
  'Lernanalyse mit Verlauf und Empfehlungen',
  'KI-Tutor: Dein Kind kann bei Fehlern nachfragen',
] as const;
