export type FocusTimerStatus = 'idle' | 'running' | 'paused' | 'completed';
export type FocusTimerMode = 'focus' | 'break';

export interface FocusTimerState {
  sessionId: string | null;
  status: FocusTimerStatus;
  mode: FocusTimerMode;
  startedAt: number | null;
  sessionStartedAt: number | null;
  durationMs: number;
  plannedDurationMs: number;
  pausedRemainingMs: number | null;
  linkedTaskId: string | null;
  completedFocusCount: number;
  recorded: boolean;
}

export function createInitialTimerState(defaultFocusMinutes = 25): FocusTimerState {
  const durationMs = defaultFocusMinutes * 60_000;
  return {
    sessionId: null,
    status: 'idle',
    mode: 'focus',
    startedAt: null,
    sessionStartedAt: null,
    durationMs,
    plannedDurationMs: durationMs,
    pausedRemainingMs: null,
    linkedTaskId: null,
    completedFocusCount: 0,
    recorded: false,
  };
}

export function computeRemainingMs(state: FocusTimerState, now: number): number {
  if (state.status === 'idle') {
    return state.plannedDurationMs;
  }
  if (state.status === 'completed') {
    return 0;
  }
  if (state.status === 'paused') {
    return Math.max(0, state.pausedRemainingMs ?? 0);
  }
  if (state.startedAt === null) {
    return Math.max(0, state.durationMs);
  }
  const elapsedInSegment = Math.max(0, now - state.startedAt);
  return Math.max(0, state.durationMs - elapsedInSegment);
}

export function computeElapsedMs(state: FocusTimerState, now: number): number {
  const remaining = computeRemainingMs(state, now);
  return Math.max(0, Math.min(state.plannedDurationMs, state.plannedDurationMs - remaining));
}

export function syncTimerWithNow(state: FocusTimerState, now: number): FocusTimerState {
  if (state.status !== 'running') {
    return state;
  }
  const remaining = computeRemainingMs(state, now);
  if (remaining <= 0) {
    return {
      ...state,
      status: 'completed',
      pausedRemainingMs: 0,
    };
  }
  return state;
}

export function startTimerSession(
  state: FocusTimerState,
  params: {
    mode: FocusTimerMode;
    durationMs: number;
    linkedTaskId: string | null;
    now: number;
    sessionId?: string;
  },
): FocusTimerState {
  if (state.status === 'running' || state.status === 'paused') {
    throw new Error('A focus or break session is already active.');
  }

  return {
    ...state,
    sessionId: params.sessionId ?? crypto.randomUUID(),
    status: 'running',
    mode: params.mode,
    startedAt: params.now,
    sessionStartedAt: params.now,
    durationMs: params.durationMs,
    plannedDurationMs: params.durationMs,
    pausedRemainingMs: null,
    linkedTaskId: params.mode === 'focus' ? params.linkedTaskId : null,
    recorded: false,
  };
}

export function pauseTimerSession(state: FocusTimerState, now: number): FocusTimerState {
  if (state.status !== 'running') {
    return state;
  }
  const remaining = computeRemainingMs(state, now);
  if (remaining <= 0) {
    return {
      ...state,
      status: 'completed',
      pausedRemainingMs: 0,
    };
  }
  return {
    ...state,
    status: 'paused',
    startedAt: null,
    pausedRemainingMs: remaining,
  };
}

export function resumeTimerSession(state: FocusTimerState, now: number): FocusTimerState {
  if (state.status !== 'paused') {
    return state;
  }
  const remaining = Math.max(0, state.pausedRemainingMs ?? 0);
  if (remaining <= 0) {
    return {
      ...state,
      status: 'completed',
      pausedRemainingMs: 0,
    };
  }
  return {
    ...state,
    status: 'running',
    startedAt: now,
    durationMs: remaining,
    pausedRemainingMs: null,
  };
}

export function resetTimerSession(
  state: FocusTimerState,
  nextPlannedDurationMs: number,
  mode: FocusTimerMode = 'focus',
): FocusTimerState {
  return {
    ...state,
    sessionId: null,
    status: 'idle',
    mode,
    startedAt: null,
    sessionStartedAt: null,
    durationMs: nextPlannedDurationMs,
    plannedDurationMs: nextPlannedDurationMs,
    pausedRemainingMs: null,
    recorded: false,
  };
}

export function formatDurationClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
