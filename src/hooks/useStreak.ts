import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { ladeLerntage, lokalerTag, tageZwischen } from '@/lib/streak';

export type StreakStatus = 'active' | 'dim' | 'frozen';

const statusFuer = (pause: number): StreakStatus => (pause === 0 ? 'active' : pause === 1 ? 'dim' : 'frozen');

interface StreakState {
  streak: number;
  status: StreakStatus;
  inactiveDays: number;
  canRecover: boolean;
  lastActivityDate: string | null;
  loading: boolean;
  reload: () => Promise<void>;
}

export function useStreak(userId?: string): StreakState {
  const [streak, setStreak] = useState(0);
  const [status, setStatus] = useState<StreakStatus>('active');
  const [inactiveDays, setInactiveDays] = useState(0);
  const [lastActivityDate, setLastActivityDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const calculateStreak = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      const stand = await ladeLerntage(userId);

      if (!stand) {
        // Nicht geladen: den zuletzt gespeicherten Stand zeigen und nichts
        // überschreiben. Ein Netzfehler ist keine gerissene Kette.
        const { data } = await supabase
          .from('user_streak_states')
          .select('streak_value, last_activity_date')
          .eq('user_id', userId)
          .maybeSingle();
        if (data?.last_activity_date) {
          const pause = Math.max(0, tageZwischen(data.last_activity_date, lokalerTag(new Date())));
          setStreak(pause >= 3 ? 0 : data.streak_value);
          setStatus(statusFuer(pause));
          setInactiveDays(pause);
          setLastActivityDate(data.last_activity_date);
        }
        return;
      }

      setStreak(stand.streak);
      setStatus(statusFuer(stand.inaktiveTage));
      setInactiveDays(stand.inaktiveTage);
      setLastActivityDate(stand.letzterTag);
      if (!stand.letzterTag) return;

      // Für ältere App-Versionen auf anderen Geräten; die Datenbank trägt
      // dabei selbst den gerechneten Wert ein (lerntage_absichern).
      await supabase.from('user_streak_states').upsert({
        user_id: userId,
        streak_value: stand.streak,
        status: statusFuer(stand.inaktiveTage),
        last_activity_date: stand.letzterTag,
      }, { onConflict: 'user_id' });
    } catch (error) {
      console.error('Fehler beim Berechnen des Streaks:', error);
      setStreak(0);
      setStatus('active');
      setInactiveDays(0);
      setLastActivityDate(null);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    calculateStreak();
  }, [calculateStreak]);

  return {
    streak,
    status,
    inactiveDays,
    canRecover: inactiveDays > 0 && inactiveDays <= 2 && streak > 0,
    lastActivityDate,
    loading,
    reload: calculateStreak,
  };
}
