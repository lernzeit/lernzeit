/**
 * Lerntage in Folge: gezählt wird in der Datenbank (`lerntage_in_folge`), hier
 * wird nur gefragt.
 *
 * Befund 02.01.2027: 74 Lerntage in Folge, die App zeigte 19. Sie lud die
 * letzten 400 RUNDEN und zählte darin die Tage; bei 20 Runden am Tag reicht das
 * nur 20 Tage zurück. Deshalb hier nie wieder Runden laden und selbst zählen.
 *
 * Es gilt der Kalendertag in Ortszeit des Geräts: Eine Runde um 00:30 zählt zum
 * neuen Tag (Befund 30.09.2026, Ortszeit und UTC waren gemischt).
 */
import { supabase } from '@/integrations/supabase/client';

export interface Lerntage {
  /** Lerntage in Folge; 0 ab drei Tagen ohne Runde. */
  streak: number;
  /** Tage seit dem letzten Lerntag (0 = heute gelernt). */
  inaktiveTage: number;
  /** Letzter Lerntag (`YYYY-MM-DD`) oder null. */
  letzterTag: string | null;
  rundenHeute: number;
}

/** Kalendertag in Ortszeit als `YYYY-MM-DD`. */
export function lokalerTag(datum: Date): string {
  const j = datum.getFullYear();
  const m = String(datum.getMonth() + 1).padStart(2, '0');
  const t = String(datum.getDate()).padStart(2, '0');
  return `${j}-${m}-${t}`;
}

/** Ganze Kalendertage zwischen zwei Tagen (`bis` nach `von` → positiv). */
export function tageZwischen(von: string, bis: string): number {
  const [j1, m1, t1] = von.split('-').map(Number);
  const [j2, m2, t2] = bis.split('-').map(Number);
  return Math.round((Date.UTC(j2, m2 - 1, t2) - Date.UTC(j1, m1 - 1, t1)) / 86400000);
}

/** null = nicht geladen (Netzfehler). Das ist nicht dasselbe wie 0 Tage. */
export async function ladeLerntage(kindId: string): Promise<Lerntage | null> {
  const zeitzone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { data, error } = await supabase.rpc('lerntage_in_folge', {
    p_kind: kindId,
    ...(zeitzone ? { p_zeitzone: zeitzone } : {}),
  });
  const zeile = data?.[0];
  if (error || !zeile) {
    console.error('Lerntage nicht geladen:', error);
    return null;
  }
  return {
    streak: zeile.streak,
    inaktiveTage: zeile.inaktive_tage,
    letzterTag: zeile.letzter_tag,
    rundenHeute: zeile.runden_heute,
  };
}
