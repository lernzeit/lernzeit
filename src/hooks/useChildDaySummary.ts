import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { zusammenfassen } from '@/lib/anfragen';
import { ladeLerntage } from '@/lib/streak';

export interface ChildDaySummary {
  id: string;
  name: string | null;
  questionsToday: number;
  correctToday: number;
  minutesEarned: number;
  pendingRequests: number;
  streak: number;
}

export function useChildDaySummary(userId: string, linkedChildren: { id: string; name: string | null }[]) {
  const [summaries, setSummaries] = useState<Map<string, ChildDaySummary>>(new Map());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (linkedChildren.length === 0) {
      setLoading(false);
      return;
    }
    loadSummaries();
  }, [linkedChildren]);

  const loadSummaries = async () => {
    try {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayISO = todayStart.toISOString();

      const results = await Promise.all(
        linkedChildren.map(async (child) => {
          const [sessionsRes, requestsRes, lerntage] = await Promise.all([
            supabase
              .from('game_sessions')
              .select('correct_answers, total_questions, time_earned')
              .eq('user_id', child.id)
              .gte('session_date', todayISO),
            supabase
              .from('screen_time_requests')
              .select('child_id, parent_id, requested_minutes, request_message, abmachung_id, status, created_at')
              .eq('child_id', child.id)
              .order('created_at', { ascending: false })
              .limit(200),
            ladeLerntage(child.id),
          ]);

          const sessions = sessionsRes.data || [];
          const questionsToday = sessions.reduce((s, r) => s + (r.total_questions || 0), 0);
          const correctToday = sessions.reduce((s, r) => s + (r.correct_answers || 0), 0);
          const minutesEarned = Math.ceil(sessions.reduce((s, r) => s + (r.time_earned || 0), 0) / 60);
          const pendingRequests = zusammenfassen(requestsRes.data || [], userId).filter((a) => a.status === 'pending').length;

          return {
            id: child.id,
            name: child.name,
            questionsToday,
            correctToday,
            minutesEarned,
            pendingRequests,
            streak: lerntage?.streak ?? 0,
          } as ChildDaySummary;
        })
      );

      const map = new Map<string, ChildDaySummary>();
      results.forEach((r) => map.set(r.id, r));
      setSummaries(map);
    } catch (err) {
      console.error('Error loading daily summaries:', err);
    } finally {
      setLoading(false);
    }
  };

  return { summaries, loading, refresh: loadSummaries };
}
