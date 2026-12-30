import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  DEFAULT_SECONDS_PER_TASK,
  DEFAULT_WEEKDAY_MAX_MINUTES,
  DEFAULT_WEEKEND_MAX_MINUTES,
  SECONDS_PER_TASK_KEYS,
} from '@/config/childSettings';

export type ChildSettings = Record<`${(typeof SECONDS_PER_TASK_KEYS)[number]}_seconds_per_task`, number> & {
  weekday_max_minutes: number;
  weekend_max_minutes: number;
};

const VORGABEN = {
  ...Object.fromEntries(SECONDS_PER_TASK_KEYS.map((fach) => [`${fach}_seconds_per_task`, DEFAULT_SECONDS_PER_TASK])),
  weekday_max_minutes: DEFAULT_WEEKDAY_MAX_MINUTES,
  weekend_max_minutes: DEFAULT_WEEKEND_MAX_MINUTES,
} as ChildSettings;

const NACHLADEN_MS = [2000, 5000, 15000, 30000, 60000];

/** Regeln des Kindes. Ohne Kind (Demo) oder ohne eigene Regeln gelten die Vorgaben. */
export function useChildSettings(childId: string) {
  const [settings, setSettings] = useState<ChildSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!childId) {
      setSettings(VORGABEN);
      setLoading(false);
      return;
    }
    let aktiv = true;
    let timer: number | undefined;
    const laden = async (versuch: number) => {
      const { data, error } = await supabase
        .from('child_settings')
        .select('*')
        .eq('child_id', childId)
        .maybeSingle();
      if (!aktiv) return;
      if (error) {
        // Vorerst die Vorgaben, aber weiter versuchen: Nach ihnen rechnet LernZeit am Rundenende die Zeit aus
        console.error('Error loading child settings:', error);
        setSettings((bisher) => bisher ?? VORGABEN);
        if (versuch < NACHLADEN_MS.length) timer = window.setTimeout(() => void laden(versuch + 1), NACHLADEN_MS[versuch]);
      } else {
        setSettings(data ?? VORGABEN);
      }
      setLoading(false);
    };
    setLoading(true);
    void laden(0);
    return () => {
      aktiv = false;
      window.clearTimeout(timer);
    };
  }, [childId]);

  return { settings, loading };
}
