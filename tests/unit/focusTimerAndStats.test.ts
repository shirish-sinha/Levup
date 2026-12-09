import { describe, expect, it } from 'vitest';
import { calculateFocusStats } from '@/features/focus/focusStats';
import {
  computeElapsedMs,
  computeRemainingMs,
  createInitialTimerState,
  formatDurationClock,
  pauseTimerSession,
  resetTimerSession,
  resumeTimerSession,
  startTimerSession,
  syncTimerWithNow,
} from '@/features/focus/timerEngine';
import { focusConfigSchema } from '@/features/focus/validation';
import type { FocusSessionRow } from '@/infrastructure/supabase/types';

describe('Focus timer engine, validation, and statistics', () => {
  it('computes remaining time from timestamps across start, pause, resume, and refresh recovery', () => {
    const initial = createInitialTimerState(25);
    const t0 = 1_700_000_000_000;

    // Start 25-min session
    const running = startTimerSession(initial, {
      mode: 'focus',
      durationMs: 25 * 60_000,
      linkedTaskId: 'task-1',
      now: t0,
    });
    expect(running.status).toBe('running');
    expect(computeRemainingMs(running, t0 + 5 * 60_000)).toBe(20 * 60_000);

    // Pause after 5 minutes
    const paused = pauseTimerSession(running, t0 + 5 * 60_000);
    expect(paused.status).toBe('paused');
    expect(paused.pausedRemainingMs).toBe(20 * 60_000);
    // Even 10 minutes later while paused, remaining time stays 20 minutes
    expect(computeRemainingMs(paused, t0 + 15 * 60_000)).toBe(20 * 60_000);

    // Resume sets a new startedAt
    const tResume = t0 + 15 * 60_000;
    const resumed = resumeTimerSession(paused, tResume);
    expect(resumed.status).toBe('running');
    expect(resumed.startedAt).toBe(tResume);
    expect(resumed.durationMs).toBe(20 * 60_000);
    expect(computeRemainingMs(resumed, tResume + 10 * 60_000)).toBe(10 * 60_000);
    expect(computeElapsedMs(resumed, tResume + 10 * 60_000)).toBe(15 * 60_000);

    // If app was closed until after completion, syncTimerWithNow marks completed
    const completed = syncTimerWithNow(resumed, tResume + 25 * 60_000);
    expect(completed.status).toBe('completed');
    expect(computeRemainingMs(completed, tResume + 25 * 60_000)).toBe(0);

    const reset = resetTimerSession(completed, 25 * 60_000, 'focus');
    expect(reset.status).toBe('idle');
    expect(formatDurationClock(25 * 60_000)).toBe('25:00');
  });

  it('enforces single active session', () => {
    const t0 = 1_700_000_000_000;
    const running = startTimerSession(createInitialTimerState(25), {
      mode: 'focus',
      durationMs: 25 * 60_000,
      linkedTaskId: null,
      now: t0,
    });

    expect(() =>
      startTimerSession(running, {
        mode: 'break',
        durationMs: 5 * 60_000,
        linkedTaskId: null,
        now: t0 + 1000,
      }),
    ).toThrow(/already active/i);
  });

  it('validates focus and break durations with Zod', () => {
    expect(
      focusConfigSchema.safeParse({
        focusMinutes: 25,
        breakMinutes: 5,
        longBreakEnabled: true,
        sessionsBeforeLongBreak: 4,
        longBreakMinutes: 15,
      }).success,
    ).toBe(true);

    expect(
      focusConfigSchema.safeParse({
        focusMinutes: 0,
        breakMinutes: 5,
        longBreakEnabled: false,
        sessionsBeforeLongBreak: 4,
        longBreakMinutes: 15,
      }).success,
    ).toBe(false);

    expect(
      focusConfigSchema.safeParse({
        focusMinutes: 200,
        breakMinutes: 5,
        longBreakEnabled: false,
        sessionsBeforeLongBreak: 4,
        longBreakMinutes: 15,
      }).success,
    ).toBe(false);
  });

  it('calculates today minutes, week minutes, and completed sessions without breaks or streaks', () => {
    const now = new Date('2026-12-09T15:00:00'); // Wednesday
    const sessions: FocusSessionRow[] = [
      {
        id: 's1',
        user_id: 'u1',
        task_id: null,
        started_at: '2026-12-09T10:00:00',
        planned_duration_ms: 25 * 60_000,
        actual_duration_ms: 25 * 60_000,
        session_type: 'focus',
        status: 'completed',
        created_at: '2026-12-09T10:25:00',
      },
      {
        id: 's2',
        user_id: 'u1',
        task_id: null,
        started_at: '2026-12-09T11:00:00',
        planned_duration_ms: 25 * 60_000,
        actual_duration_ms: 10 * 60_000,
        session_type: 'focus',
        status: 'ended_early',
        created_at: '2026-12-09T11:10:00',
      },
      {
        id: 's3',
        user_id: 'u1',
        task_id: null,
        started_at: '2026-12-09T11:30:00',
        planned_duration_ms: 5 * 60_000,
        actual_duration_ms: 5 * 60_000,
        session_type: 'break',
        status: 'completed',
        created_at: '2026-12-09T11:35:00',
      },
      {
        id: 's4',
        user_id: 'u1',
        task_id: null,
        started_at: '2026-12-07T09:00:00', // Monday same week
        planned_duration_ms: 45 * 60_000,
        actual_duration_ms: 45 * 60_000,
        session_type: 'focus',
        status: 'completed',
        created_at: '2026-12-07T09:45:00',
      },
    ];

    expect(calculateFocusStats(sessions, now)).toEqual({
      todayFocusMinutes: 35,
      weekFocusMinutes: 80,
      completedSessionsCount: 2,
    });
  });
});
