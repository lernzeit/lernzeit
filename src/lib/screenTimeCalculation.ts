import { supabase } from '@/lib/supabase';
import { abgemachteMinuten } from '@/lib/anfragen';

export interface TodayAchievementDetail {
  name: string;
  icon: string;
  reward_minutes: number;
  earned_at: string;
}

export interface TodayScreenTimeBreakdown {
  todaySessionMinutes: number;
  todayAchievementMinutes: number;
  totalEarnedToday: number;
  todayApprovedMinutes: number;
  todayPendingMinutes: number;
  todayRequestedMinutes: number;
  totalClaimedToday: number;
  availableMinutes: number;
  achievementDetails: TodayAchievementDetail[];
  dailyLimit: number;
}

export const EMPTY_TODAY_SCREEN_TIME_BREAKDOWN: TodayScreenTimeBreakdown = {
  todaySessionMinutes: 0,
  todayAchievementMinutes: 0,
  totalEarnedToday: 0,
  todayApprovedMinutes: 0,
  todayPendingMinutes: 0,
  todayRequestedMinutes: 0,
  totalClaimedToday: 0,
  availableMinutes: 0,
  achievementDetails: [],
  dailyLimit: 0,
};

export function getTodayUtcRange(referenceDate = new Date()) {
  const start = new Date(referenceDate);
  start.setUTCHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);

  return {
    start,
    end,
    dateKey: start.toISOString().split('T')[0],
  };
}

export function isUtcWeekend(referenceDate = new Date()) {
  const day = referenceDate.getUTCDay();
  return day === 0 || day === 6;
}

function sumTimeEarned(records: Array<{ time_earned?: number | null }> | null | undefined) {
  return (records || []).reduce((sum, record) => sum + (Number(record.time_earned) || 0), 0);
}

function sumRequestedMinutes(
  requests: Array<{ requested_minutes?: number | null; status?: string | null }> | null | undefined,
  statuses?: string[]
) {
  return (requests || []).reduce((sum, request) => {
    if (statuses && !statuses.includes(request.status || '')) {
      return sum;
    }

    return sum + (Number(request.requested_minutes) || 0);
  }, 0);
}

export async function fetchTodayScreenTimeBreakdown(userId: string): Promise<TodayScreenTimeBreakdown> {
  if (!userId) {
    return { ...EMPTY_TODAY_SCREEN_TIME_BREAKDOWN };
  }

  const { start, end } = getTodayUtcRange();
  const startIso = start.toISOString();
  const endIso = end.toISOString();

  const [gameSessionsRes, learningSessionsRes, achievementsRes, requestsRes, childSettingsRes, reiseRes, adventRes] = await Promise.all([
    supabase
      .from('game_sessions')
      .select('time_earned')
      .eq('user_id', userId)
      .gte('session_date', startIso)
      .lt('session_date', endIso),
    supabase
      .from('learning_sessions')
      .select('time_earned')
      .eq('user_id', userId)
      .gte('session_date', startIso)
      .lt('session_date', endIso),
    supabase
      .from('user_achievements')
      .select(`
        earned_at,
        achievements_template (name, icon, reward_minutes)
      `)
      .eq('user_id', userId)
      .eq('is_completed', true)
      .gte('earned_at', startIso)
      .lt('earned_at', endIso)
      .order('earned_at', { ascending: false }),
    supabase
      .from('screen_time_requests')
      .select('requested_minutes, status, abmachung_id')
      .eq('child_id', userId)
      .gte('created_at', startIso)
      .lt('created_at', endIso),
    supabase
      .from('child_settings')
      .select('weekday_max_minutes, weekend_max_minutes')
      .eq('child_id', userId)
      .maybeSingle(),
    // Eltern-Bonus fuer fertige Reise-Seiten (Stufe 3, 11.10.2026)
    supabase
      .from('kind_reise_seiten')
      .select('seite, bonus_minuten, fertig_am')
      .eq('child_id', userId)
      .gt('bonus_minuten', 0)
      .gte('fertig_am', startIso)
      .lt('fertig_am', endIso),
    // Frei-Minuten aus dem Adventskalender (01.11.2026), am Tag des Öffnens
    supabase
      .from('advent_tueren')
      .select('tag, menge, geoeffnet_am')
      .eq('child_id', userId)
      .eq('art', 'minuten')
      .gte('geoeffnet_am', startIso)
      .lt('geoeffnet_am', endIso),
  ]);

  const queryErrors = [
    gameSessionsRes.error,
    learningSessionsRes.error,
    achievementsRes.error,
    requestsRes.error,
    childSettingsRes.error,
  ].filter(Boolean);

  if (queryErrors.length > 0) {
    console.error('Error loading canonical screen time breakdown:', queryErrors);
    throw queryErrors[0];
  }

  const totalSessionSeconds = sumTimeEarned(gameSessionsRes.data) + sumTimeEarned(learningSessionsRes.data);
  const todaySessionMinutes = Math.ceil(totalSessionSeconds / 60);

  const rawAchievementDetails: TodayAchievementDetail[] = (achievementsRes.data || [])
    .filter((achievement: any) => (achievement.achievements_template?.reward_minutes || 0) > 0)
    .map((achievement: any) => ({
      name: achievement.achievements_template?.name || 'Unbekannt',
      icon: achievement.achievements_template?.icon || '🏆',
      reward_minutes: achievement.achievements_template?.reward_minutes || 0,
      earned_at: achievement.earned_at,
    }))
    .concat((reiseRes.error ? [] : reiseRes.data || []).map((s: { seite: number; bonus_minuten: number; fertig_am: string }) => ({
      name: `Reise-Seite ${s.seite} fertig`,
      icon: '📄',
      reward_minutes: Number(s.bonus_minuten) || 0,
      earned_at: s.fertig_am,
    })))
    .concat((adventRes.error ? [] : adventRes.data || []).map((t: { tag: number; menge: number | null; geoeffnet_am: string }) => ({
      name: `Adventskalender, Türchen ${t.tag}`,
      icon: '🎁',
      reward_minutes: Number(t.menge) || 0,
      earned_at: t.geoeffnet_am,
    })));

  const rawAchievementMinutes = rawAchievementDetails.reduce(
    (sum, achievement) => sum + achievement.reward_minutes,
    0,
  );

  const todayApprovedMinutes = sumRequestedMinutes(requestsRes.data, ['approved']);
  const todayPendingMinutes = sumRequestedMinutes(requestsRes.data, ['pending']);
  const todayRequestedMinutes = sumRequestedMinutes(requestsRes.data);
  const totalClaimedToday = todayApprovedMinutes + todayPendingMinutes;

  const isWeekend = isUtcWeekend(start);
  const dailyLimit = childSettingsRes.data
    ? (isWeekend ? childSettingsRes.data.weekend_max_minutes : childSettingsRes.data.weekday_max_minutes)
    : (isWeekend ? 60 : 30);

  const cappedSessionMinutes = Math.min(todaySessionMinutes, dailyLimit);
  const maxAchievementMinutesWithinLimit = Math.max(0, dailyLimit - cappedSessionMinutes);
  let remainingAchievementMinutes = maxAchievementMinutesWithinLimit;
  const achievementDetails = rawAchievementDetails.map((achievement) => {
    const effectiveReward = Math.min(achievement.reward_minutes, remainingAchievementMinutes);
    remainingAchievementMinutes -= effectiveReward;

    return {
      ...achievement,
      reward_minutes: effectiveReward,
    };
  }).filter((achievement) => achievement.reward_minutes > 0);

  const todayAchievementMinutes = achievementDetails.reduce(
    (sum, achievement) => sum + achievement.reward_minutes,
    0,
  );
  const totalEarnedToday = cappedSessionMinutes + todayAchievementMinutes;
  // Gleiche Rechnung im Server (screen-time-request)
  const availableMinutes = Math.max(0, Math.min(totalEarnedToday + abgemachteMinuten(requestsRes.data || []), dailyLimit) - totalClaimedToday);

  return {
    todaySessionMinutes: cappedSessionMinutes,
    todayAchievementMinutes,
    totalEarnedToday,
    todayApprovedMinutes,
    todayPendingMinutes,
    todayRequestedMinutes,
    totalClaimedToday,
    availableMinutes,
    achievementDetails,
    dailyLimit,
  };
}
