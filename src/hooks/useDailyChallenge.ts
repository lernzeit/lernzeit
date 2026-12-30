import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { isSubjectAvailableForGrade } from '@/lib/category';

export interface DailyChallenge {
  id?: string;
  challenge_type: 'subject' | 'speed' | 'perfect';
  challenge_params: {
    subject?: string;
    target_questions: number;
    target_accuracy?: number;
    max_seconds?: number;
  };
  reward_minutes: number;
  is_completed: boolean;
  completed_at?: string;
}

const SUBJECTS = ['math', 'german', 'english', 'geography', 'history', 'physics', 'biology', 'chemistry', 'latin', 'french'];
const SUBJECT_NAMES: Record<string, string> = {
  math: 'Mathe', german: 'Deutsch', english: 'Englisch',
  geography: 'Geographie', history: 'Geschichte', physics: 'Physik',
  biology: 'Biologie', chemistry: 'Chemie', latin: 'Latein', french: 'Französisch',
};

/**
 * Pick a subject for a "Fach-Challenge". Prefers subjects where the child
 * has the most learning need (low mastery / many wrong answers in the last 14 days),
 * restricted ONLY to subjects that are visible for the child (parent visibility
 * settings). Grade-based filtering is intentionally NOT applied here, because
 * the parent decides which subjects the child practises.
 * Falls back to any visible subject; finally to "math".
 */
async function pickSubjectForChallenge(
  userId: string,
  dateStr: string,
  positiveHash: number
): Promise<string> {
  // Determine allowed subjects:
  // 1) If the parent has set explicit visibility (Premium feature), respect it.
  // 2) Otherwise (no Premium / no rows) fall back to the child's grade-based
  //    subject canon (Subject_GRADE_CONSTANTS via isSubjectAvailableForGrade).
  let allowed: string[] = [];
  try {
    const { data: visibility } = await supabase
      .from('child_subject_visibility')
      .select('subject, is_visible')
      .eq('child_id', userId);
    if (visibility && visibility.length > 0) {
      allowed = visibility
        .filter((v) => v.is_visible !== false)
        .map((v) => v.subject)
        .filter((s) => SUBJECTS.includes(s));
    }
  } catch {
    // ignore visibility errors
  }

  if (allowed.length === 0) {
    // No visibility config → use grade-based filter.
    let grade: number | null = null;
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('grade')
        .eq('id', userId)
        .maybeSingle();
      grade = profile?.grade ?? null;
    } catch {
      // ignore
    }
    if (grade && grade > 0) {
      allowed = SUBJECTS.filter((s) => isSubjectAvailableForGrade(s, grade!));
    }
  }

  if (allowed.length === 0) return 'math';

  // 4) Score subjects by learning need (lower mastery + recent wrong answers = higher need)
  const sinceIso = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const [diffRes, sessionRes] = await Promise.all([
    supabase
      .from('user_difficulty_profiles')
      .select('category, mastery_score')
      .eq('user_id', userId),
    supabase
      .from('game_sessions')
      .select('category, correct_answers, total_questions')
      .eq('user_id', userId)
      .gte('session_date', sinceIso),
  ]);

  const masteryBySubject: Record<string, number> = {};
  for (const row of diffRes.data || []) {
    if (row.category) masteryBySubject[row.category] = Number(row.mastery_score) || 0;
  }

  const wrongBySubject: Record<string, number> = {};
  const totalBySubject: Record<string, number> = {};
  for (const row of sessionRes.data || []) {
    const cat = row.category;
    if (!cat) continue;
    const total = row.total_questions || 0;
    const correct = row.correct_answers || 0;
    wrongBySubject[cat] = (wrongBySubject[cat] || 0) + Math.max(0, total - correct);
    totalBySubject[cat] = (totalBySubject[cat] || 0) + total;
  }

  // Need score: higher = more need. Mastery contributes (1 - mastery) ∈ [0,1].
  // Wrong answers contribute via (wrong / (wrong + 5)) ∈ [0,1).
  const scored = allowed.map((subject) => {
    const mastery = masteryBySubject[subject];
    const wrong = wrongBySubject[subject] || 0;
    const masteryNeed = mastery !== undefined ? Math.max(0, 1 - mastery) : 0.5;
    const errorNeed = wrong / (wrong + 5);
    return { subject, score: masteryNeed * 0.6 + errorNeed * 0.4 };
  });

  // Pick deterministically among the top candidates using the daily hash.
  scored.sort((a, b) => b.score - a.score);
  const topN = Math.min(3, scored.length);
  const top = scored.slice(0, topN);
  return top[positiveHash % top.length].subject;
}

/**
 * Deterministically generate today's challenge from date + userId.
 * Subject for "subject" challenges is picked from allowed subjects,
 * weighted toward areas with the most learning need.
 */
async function generateChallenge(
  userId: string,
  dateStr: string
): Promise<Omit<DailyChallenge, 'id' | 'is_completed' | 'completed_at'>> {
  // Simple hash from date + userId
  let hash = 0;
  const seed = `${dateStr}-${userId}`;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  }
  const positiveHash = Math.abs(hash);

  const challengeTypes: ('subject' | 'speed' | 'perfect')[] = ['subject', 'speed', 'perfect'];
  const type = challengeTypes[positiveHash % 3];

  switch (type) {
    case 'subject': {
      const subject = await pickSubjectForChallenge(userId, dateStr, positiveHash);
      return {
        challenge_type: 'subject',
        challenge_params: {
          subject,
          target_questions: 10,
          target_accuracy: 70,
        },
        reward_minutes: 3,
      };
    }
    case 'speed': {
      return {
        challenge_type: 'speed',
        challenge_params: {
          target_questions: 5,
          max_seconds: 180,
        },
        reward_minutes: 2,
      };
    }
    case 'perfect': {
      return {
        challenge_type: 'perfect',
        challenge_params: {
          target_questions: 5,
          target_accuracy: 100,
        },
        reward_minutes: 3,
      };
    }
  }
}

function getTodayDateStr(): string {
  return new Date().toISOString().split('T')[0];
}

export function useDailyChallenge(userId?: string) {
  const [challenge, setChallenge] = useState<DailyChallenge | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOrCreate = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }

    const today = getTodayDateStr();

    try {
      // Check if challenge exists for today
      const { data: existing } = await supabase
        .from('daily_challenges')
        .select('*')
        .eq('user_id', userId)
        .eq('challenge_date', today)
        .maybeSingle();

      if (existing) {
        // Heal: if today's stored "subject" challenge points at a subject that
        // is no longer valid for this child, regenerate it. A subject is
        // invalid if either: (a) the parent has explicitly hidden it via
        // child_subject_visibility, or (b) no visibility rows exist and the
        // subject is outside the child's grade canon.
        const params = existing.challenge_params as DailyChallenge['challenge_params'];
        let needsRegen = false;
        if (existing.challenge_type === 'subject' && !existing.is_completed && params?.subject) {
          const { data: visAll } = await supabase
            .from('child_subject_visibility')
            .select('subject, is_visible')
            .eq('child_id', userId);
          if (visAll && visAll.length > 0) {
            const match = visAll.find((v) => v.subject === params.subject);
            if (match && match.is_visible === false) needsRegen = true;
          } else {
            // No visibility config → check grade canon.
            const { data: profile } = await supabase
              .from('profiles')
              .select('grade')
              .eq('id', userId)
              .maybeSingle();
            const grade = profile?.grade ?? null;
            if (grade && grade > 0 && !isSubjectAvailableForGrade(params.subject, grade)) {
              needsRegen = true;
            }
          }
        }

        if (needsRegen) {
          const regen = await generateChallenge(userId, today);
          const { data: updated } = await supabase
            .from('daily_challenges')
            .update({
              challenge_type: regen.challenge_type,
              challenge_params: regen.challenge_params as any,
              reward_minutes: regen.reward_minutes,
            })
            .eq('id', existing.id)
            .select()
            .single();
          const row = updated || existing;
          setChallenge({
            id: row.id,
            challenge_type: row.challenge_type as DailyChallenge['challenge_type'],
            challenge_params: row.challenge_params as DailyChallenge['challenge_params'],
            reward_minutes: row.reward_minutes,
            is_completed: row.is_completed,
            completed_at: row.completed_at,
          });
        } else {
          setChallenge({
            id: existing.id,
            challenge_type: existing.challenge_type as DailyChallenge['challenge_type'],
            challenge_params: existing.challenge_params as DailyChallenge['challenge_params'],
            reward_minutes: existing.reward_minutes,
            is_completed: existing.is_completed,
            completed_at: existing.completed_at,
          });
        }
      } else {
        // Generate deterministically and save
        const generated = await generateChallenge(userId, today);
        // Zwei Aufrufe gleichzeitig: Der zweite legt nichts an und liest unten die vorhandene Zeile
        const { data: inserted, error } = await supabase
          .from('daily_challenges')
          .upsert({
            user_id: userId,
            challenge_date: today,
            ...generated,
            challenge_params: generated.challenge_params as any,
          }, { onConflict: 'user_id,challenge_date', ignoreDuplicates: true })
          .select()
          .maybeSingle();

        if (inserted && !error) {
          setChallenge({
            id: inserted.id,
            challenge_type: inserted.challenge_type as DailyChallenge['challenge_type'],
            challenge_params: inserted.challenge_params as DailyChallenge['challenge_params'],
            reward_minutes: inserted.reward_minutes,
            is_completed: inserted.is_completed,
            completed_at: inserted.completed_at,
          });
        } else {
          const { data: retry } = await supabase
            .from('daily_challenges')
            .select('*')
            .eq('user_id', userId)
            .eq('challenge_date', today)
            .maybeSingle();
          if (retry) {
            setChallenge({
              id: retry.id,
              challenge_type: retry.challenge_type as DailyChallenge['challenge_type'],
              challenge_params: retry.challenge_params as DailyChallenge['challenge_params'],
              reward_minutes: retry.reward_minutes,
              is_completed: retry.is_completed,
              completed_at: retry.completed_at,
            });
          }
        }
      }
    } catch (err) {
      console.error('Error loading daily challenge:', err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadOrCreate();
  }, [loadOrCreate]);

  /**
   * Check if a completed session satisfies today's challenge.
   * Call after each game session is saved.
   */
  const checkCompletion = useCallback(async (sessionData: {
    subject: string;
    correctAnswers: number;
    totalQuestions: number;
    timeSpentSeconds: number;
  }): Promise<boolean> => {
    if (!userId || !challenge || challenge.is_completed) return false;

    const today = getTodayDateStr();
    const todayStart = new Date(today + 'T00:00:00').toISOString();

    const params = challenge.challenge_params;

    switch (challenge.challenge_type) {
      case 'subject': {
        // Need X questions in a specific subject with Y% accuracy today
        if (!params.subject) return false;
        const { data: sessions } = await supabase
          .from('game_sessions')
          .select('correct_answers, total_questions')
          .eq('user_id', userId)
          .eq('category', params.subject)
          .gte('session_date', todayStart);

        if (!sessions) return false;
        const totalQ = sessions.reduce((s, r) => s + (r.total_questions || 0), 0);
        const totalC = sessions.reduce((s, r) => s + (r.correct_answers || 0), 0);
        const accuracy = totalQ > 0 ? (totalC / totalQ) * 100 : 0;

        if (totalQ >= params.target_questions && accuracy >= (params.target_accuracy || 0)) {
          return await markCompleted();
        }
        return false;
      }

      case 'speed': {
        // Complete X questions in under Y seconds (single session)
        if (
          sessionData.totalQuestions >= (params.target_questions || 5) &&
          sessionData.timeSpentSeconds <= (params.max_seconds || 180)
        ) {
          return await markCompleted();
        }
        return false;
      }

      case 'perfect': {
        // Get 100% accuracy in a session with at least X questions
        if (
          sessionData.totalQuestions >= (params.target_questions || 5) &&
          sessionData.correctAnswers === sessionData.totalQuestions
        ) {
          return await markCompleted();
        }
        return false;
      }
    }

    return false;
  }, [userId, challenge]);

  const markCompleted = async (): Promise<boolean> => {
    if (!challenge?.id) return false;

    const { error } = await supabase
      .from('daily_challenges')
      .update({ is_completed: true, completed_at: new Date().toISOString() })
      .eq('id', challenge.id);

    if (!error) {
      setChallenge(prev => prev ? { ...prev, is_completed: true, completed_at: new Date().toISOString() } : null);
      return true;
    }
    return false;
  };

  return {
    challenge,
    loading,
    checkCompletion,
    refresh: loadOrCreate,
    getDescription: () => {
      if (!challenge) return '';
      const p = challenge.challenge_params;
      switch (challenge.challenge_type) {
        case 'subject':
          return `Beantworte ${p.target_questions} ${SUBJECT_NAMES[p.subject || ''] || p.subject}-Fragen mit mind. ${p.target_accuracy}% richtig`;
        case 'speed':
          return `Löse ${p.target_questions} Aufgaben in unter ${Math.floor((p.max_seconds || 180) / 60)} Minuten`;
        case 'perfect':
          return `Beantworte ${p.target_questions} Fragen alle richtig – 100% Genauigkeit`;
      }
    },
    getEmoji: () => {
      if (!challenge) return '🎯';
      switch (challenge.challenge_type) {
        case 'subject': return '📚';
        case 'speed': return '⚡';
        case 'perfect': return '💎';
      }
    },
    getTitle: () => {
      if (!challenge) return 'Tägliche Herausforderung';
      switch (challenge.challenge_type) {
        case 'subject': return 'Fach-Challenge';
        case 'speed': return 'Speed-Challenge';
        case 'perfect': return 'Perfekt-Challenge';
      }
    },
  };
}
