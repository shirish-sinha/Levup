import type { FocusSessionRow } from '@/infrastructure/supabase/types';

export interface FocusStatsSummary {
  todayFocusMinutes: number;
  weekFocusMinutes: number;
  completedSessionsCount: number;
}

function getLocalStartOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function getLocalStartOfWeek(date: Date): Date {
  const startOfDay = getLocalStartOfDay(date);
  // Monday-start week
  const day = startOfDay.getDay();
  const diffToMonday = (day + 6) % 7;
  startOfDay.setDate(startOfDay.getDate() - diffToMonday);
  return startOfDay;
}

export function calculateFocusStats(
  sessions: readonly FocusSessionRow[],
  now: Date = new Date(),
): FocusStatsSummary {
  const startOfTodayMs = getLocalStartOfDay(now).getTime();
  const startOfWeekMs = getLocalStartOfWeek(now).getTime();

  let todayFocusMs = 0;
  let weekFocusMs = 0;
  let completedSessionsCount = 0;

  for (const session of sessions) {
    if (session.session_type !== 'focus') continue;

    if (session.status === 'completed') {
      completedSessionsCount += 1;
    }

    const startedMs = new Date(session.started_at).getTime();
    if (Number.isNaN(startedMs)) continue;

    if (startedMs >= startOfTodayMs) {
      todayFocusMs += session.actual_duration_ms;
    }
    if (startedMs >= startOfWeekMs) {
      weekFocusMs += session.actual_duration_ms;
    }
  }

  return {
    todayFocusMinutes: Math.round(todayFocusMs / 60_000),
    weekFocusMinutes: Math.round(weekFocusMs / 60_000),
    completedSessionsCount,
  };
}
