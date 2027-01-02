/**
 * „Abgemacht“ (02.01.2027): Eltern legen Aufgaben rund ums Lernen an, das Kind meldet sie als erledigt, daraus wird eine
 * normale Bildschirmzeit-Anfrage. Regeln und Rechte stehen in der Datenbank (20270102150000_abgemacht.sql).
 */
import { supabase } from '@/lib/supabase';

/** Fenster-Ereignis: eine Bildschirmzeit-Anfrage ist neu oder wurde beantwortet */
export const ANFRAGEN_GEAENDERT = 'lernzeit:anfragen-geaendert';

export const TITEL_MAX = 60;
export const ABMACHUNG_MINUTEN = [5, 10, 15, 20, 30] as const;
export const VORSCHLAEGE = ['20 Minuten lesen', 'Vokabeln abfragen', 'Hausaufgaben fertig', 'Instrument üben', 'Ranzen packen'] as const;
/** Index 0 = Montag = Wochentag 1 */
export const WOCHENTAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;

export interface Abmachung {
  id: string;
  titel: string;
  minuten: number;
  /** 1 = Montag … 7 = Sonntag, null = einmal */
  wochentage: number[] | null;
  /** Ohne Premium läuft nur die älteste */
  ruht: boolean;
  heute: boolean;
  stand: 'offen' | 'wartet' | 'genehmigt' | 'abgelehnt';
}

export function wannText(wochentage: number[] | null): string {
  if (!wochentage) return 'einmal';
  if (wochentage.length === 7) return 'jeden Tag';
  const tage = [...wochentage].sort((a, b) => a - b);
  if (tage.join() === '1,2,3,4,5') return 'Montag bis Freitag';
  if (tage.join() === '6,7') return 'am Wochenende';
  return tage.map((t) => WOCHENTAGE[t - 1]).join(', ');
}

/** Was das Kind heute sieht: höchstens drei offene, dazu alles, was es heute schon gemeldet hat. */
export function fuerHeute(liste: Abmachung[]): Abmachung[] {
  let offene = 0;
  return liste.filter((a) => a.stand !== 'offen' || (a.heute && !a.ruht && ++offene <= 3));
}

/** Warum „Erledigt“ nicht ging, in Worten für das Kind. */
export function erledigtFehler(grund: string | undefined): string {
  switch (grund) {
    case 'obergrenze': return 'Für heute ist dein Tageslimit erreicht. Morgen geht es wieder.';
    case 'schon_gemeldet': return 'Das hast du schon gemeldet.';
    case 'nicht_verbunden': return 'Verbinde dich zuerst mit deinen Eltern.';
    case 'weg': case 'ruht': case 'nicht_heute': return 'Diese Abmachung gilt gerade nicht.';
    default: return 'Das hat nicht geklappt. Bitte versuch es noch einmal.';
  }
}

/** Warum das Anlegen nicht ging, in Worten für die Eltern. */
export function anlegenFehler(grund: string | undefined): string {
  switch (grund) {
    case 'premium': return 'Ohne Premium geht eine Abmachung zur gleichen Zeit.';
    case 'zu_viele': return 'Mehr als 30 Abmachungen gehen nicht. Beende zuerst eine.';
    case 'angaben': return 'Bitte prüf den Text und die Minuten.';
    default: return 'Nicht gespeichert. Bitte versuch es noch einmal.';
  }
}

/** null = nicht geladen (Netzfehler), nicht „keine“ */
export async function ladeAbmachungen(kindId: string): Promise<{ premium: boolean; abmachungen: Abmachung[] } | null> {
  const { data, error } = await supabase.rpc('abmachungen_des_kindes', { p_kind: kindId });
  const d = data as unknown as { premium?: boolean; abmachungen?: Abmachung[] } | null;
  if (error || !Array.isArray(d?.abmachungen)) return null;
  return { premium: d.premium === true, abmachungen: d.abmachungen };
}
