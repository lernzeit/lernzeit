import { DEFAULT_SECONDS_PER_TASK } from '@/config/childSettings';
import type { Rolle } from '@/lib/gewaehlteRolle';

/** Nach der Proberunde ins Registrierungsformular: Rolle und Klasse stehen dort schon. */
export interface KontoVorgabe {
  rolle: Rolle;
  klasse: number;
}

/**
 * Satz am Ende der Proberunde. „wären“, weil nichts gutgeschrieben wird: Zeit verdient nur ein Kind mit Konto, und Eltern
 * geben sie frei.
 */
export function probeZeitSatz(richtig: number): string {
  const sekunden = richtig * DEFAULT_SECONDS_PER_TASK;
  if (sekunden <= 0) return `Jede richtige Aufgabe wären ${DEFAULT_SECONDS_PER_TASK} Sekunden Bildschirmzeit.`;
  if (sekunden < 60) return `Das wären ${sekunden} Sekunden Bildschirmzeit.`;
  if (sekunden === 60) return 'Das wäre 1 Minute Bildschirmzeit.';
  return `Das wären ${(sekunden / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Minuten Bildschirmzeit.`;
}
