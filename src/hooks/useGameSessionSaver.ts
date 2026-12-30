import { useCallback, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import type { TablesInsert } from '@/integrations/supabase/types';

interface SaveSessionParams {
  /** Kennung der Runde, für jeden Versuch dieselbe: So steht sie nie doppelt in der Datenbank. */
  id: string;
  category: string;
  grade: number;
  correctAnswers: number;
  totalQuestions: number;
  timeSpentSeconds: number;
  earnedSeconds: number;
  questionSource?: string;
  suppressEarnedMinutes?: boolean;
  /** Gesetzt, wenn die Runde ueber die Lernplan-Karte gestartet wurde. */
  learningPlanId?: string | null;
}

interface SaveSessionResult {
  success: boolean;
  sessionId?: string;
  error?: string;
}

const NOCHMAL_MS = [2000, 5000, 10000];

/**
 * Runde eintragen. Bis 30.12.2026 ging sie samt verdienter Zeit verloren, wenn die Verbindung am Rundenende
 * kurz weg war. Kam nur die Antwort nicht an, ist sie schon gespeichert – deshalb nach einem Fehler nachsehen.
 */
async function trageRundeEin(zeile: TablesInsert<'game_sessions'> & { id: string }): Promise<string | null> {
  for (let versuch = 0; ; versuch++) {
    const { error, status } = await supabase.from('game_sessions').insert(zeile);
    if (!error) return null;
    const { data } = await supabase.from('game_sessions').select('id').eq('id', zeile.id).maybeSingle();
    if (data) return null;
    const lohnt = status === 0 || status >= 500;
    if (!lohnt || versuch >= NOCHMAL_MS.length) return error.message;
    await new Promise((weiter) => setTimeout(weiter, NOCHMAL_MS[versuch]));
  }
}

/**
 * Hook to consistently save game sessions to the database.
 * Handles all DB operations for completed learning sessions.
 * 
 * IMPORTANT: time_earned is ALWAYS stored in SECONDS for consistency.
 * This hook also creates entries in user_earned_minutes for screen time requests.
 */
export function useGameSessionSaver() {
  const { user } = useAuth();
  const [isSaving, setIsSaving] = useState(false);

  const saveSession = useCallback(async ({
    id: sessionId,
    category,
    grade,
    correctAnswers,
    totalQuestions,
    timeSpentSeconds,
    earnedSeconds,
    questionSource = 'template-bank',
    suppressEarnedMinutes = false,
    learningPlanId = null
  }: SaveSessionParams): Promise<SaveSessionResult> => {
    if (!user) {
      console.warn('⚠️ Cannot save session: User not authenticated');
      return { success: false, error: 'Not authenticated' };
    }

    setIsSaving(true);
    
    try {
      const fehler = await trageRundeEin({
        id: sessionId,
        user_id: user.id,
        category: category.toLowerCase(),
        grade,
        correct_answers: correctAnswers,
        total_questions: totalQuestions,
        time_spent: timeSpentSeconds,
        time_earned: earnedSeconds, // ALWAYS in seconds
        duration_seconds: Math.round(timeSpentSeconds),
        score: Math.round((correctAnswers / totalQuestions) * 100),
        question_source: questionSource,
        learning_plan_id: learningPlanId,
        session_date: new Date().toISOString(),
      });

      if (fehler) {
        console.error('❌ Error saving game session:', fehler);
        return { success: false, error: fehler };
      }

      // Convert earned seconds to minutes for screen time tracking
      const earnedMinutes = Math.ceil(earnedSeconds / 60);
      
      if (earnedMinutes > 0 && !suppressEarnedMinutes) {
        // Create entry in user_earned_minutes for screen time requests
        // Note: minutes_remaining is a generated column (minutes_earned - minutes_requested)
        const { error: earnedError } = await supabase
          .from('user_earned_minutes')
          .insert({
            user_id: user.id,
            session_id: sessionId,
            session_type: 'game',
            minutes_earned: earnedMinutes,
            minutes_requested: 0,
            earned_at: new Date().toISOString()
          });

        if (earnedError) {
          console.error('⚠️ Error saving earned minutes (session saved):', earnedError);
          // Don't fail the whole operation - session is saved
        } else {
          console.log('✅ Earned minutes tracked:', earnedMinutes, 'min');
        }
      }

      return { success: true, sessionId };
    } catch (error) {
      console.error('❌ Exception saving game session:', error);
      return { success: false, error: String(error) };
    } finally {
      setIsSaving(false);
    }
  }, [user]);

  return {
    saveSession,
    isSaving,
    userId: user?.id
  };
}
