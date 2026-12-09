import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  createInitialTimerState,
  pauseTimerSession,
  resetTimerSession,
  resumeTimerSession,
  startTimerSession,
  syncTimerWithNow,
  type FocusTimerMode,
  type FocusTimerState,
  type FocusTimerStatus,
} from './timerEngine';
import { DEFAULT_FOCUS_CONFIG, type FocusConfig } from './validation';

export function isFocusSessionActive(status: FocusTimerStatus): boolean {
  return status === 'running' || status === 'paused';
}

interface FocusStoreState {
  ownerUserId: string | null;
  timer: FocusTimerState;
  config: FocusConfig;
  soundEnabled: boolean;
  pwaUpdatePending: boolean;

  syncUserContext: (userId: string | null) => void;
  setConfig: (config: FocusConfig) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setLinkedTaskId: (taskId: string | null) => void;
  setPwaUpdatePending: (pending: boolean) => void;

  startSession: (mode: FocusTimerMode, now?: number) => void;
  pauseSession: (now?: number) => void;
  resumeSession: (now?: number) => void;
  resetSession: (mode?: FocusTimerMode) => void;
  syncNow: (now?: number) => void;
  markRecorded: (incrementFocusCount: boolean) => void;
}

export const useFocusStore = create<FocusStoreState>()(
  persist(
    (set, get) => ({
      ownerUserId: null,
      timer: createInitialTimerState(DEFAULT_FOCUS_CONFIG.focusMinutes),
      config: DEFAULT_FOCUS_CONFIG,
      soundEnabled: false,
      pwaUpdatePending: false,

      syncUserContext: (userId) => {
        const { ownerUserId, config } = get();
        if (userId === ownerUserId) {
          return;
        }
        set({
          ownerUserId: userId,
          timer: createInitialTimerState(config.focusMinutes),
        });
      },

      setConfig: (config) => {
        const current = get().timer;
        const nextPlannedMs =
          current.mode === 'focus' ? config.focusMinutes * 60_000 : config.breakMinutes * 60_000;
        set({
          config,
          timer:
            current.status === 'idle'
              ? resetTimerSession(current, nextPlannedMs, current.mode)
              : current,
        });
      },

      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),

      setLinkedTaskId: (linkedTaskId) =>
        set((state) => ({
          timer: { ...state.timer, linkedTaskId },
        })),

      setPwaUpdatePending: (pwaUpdatePending) => set({ pwaUpdatePending }),

      startSession: (mode, now = Date.now()) => {
        const { timer, config } = get();
        let durationMinutes = config.focusMinutes;
        if (mode === 'break') {
          const isLongBreak =
            config.longBreakEnabled &&
            timer.completedFocusCount > 0 &&
            timer.completedFocusCount % config.sessionsBeforeLongBreak === 0;
          durationMinutes = isLongBreak ? config.longBreakMinutes : config.breakMinutes;
        }
        const nextTimer = startTimerSession(timer, {
          mode,
          durationMs: durationMinutes * 60_000,
          linkedTaskId: timer.linkedTaskId,
          now,
        });
        set({ timer: nextTimer });
      },

      pauseSession: (now = Date.now()) =>
        set((state) => ({
          timer: pauseTimerSession(state.timer, now),
        })),

      resumeSession: (now = Date.now()) =>
        set((state) => ({
          timer: resumeTimerSession(state.timer, now),
        })),

      resetSession: (mode = 'focus') => {
        const { timer, config } = get();
        const durationMinutes = mode === 'focus' ? config.focusMinutes : config.breakMinutes;
        set({
          timer: resetTimerSession(timer, durationMinutes * 60_000, mode),
        });
      },

      syncNow: (now = Date.now()) => {
        const current = get().timer;
        const next = syncTimerWithNow(current, now);
        if (next !== current) {
          set({ timer: next });
        }
      },

      markRecorded: (incrementFocusCount) =>
        set((state) => ({
          timer: {
            ...state.timer,
            recorded: true,
            completedFocusCount: incrementFocusCount
              ? state.timer.completedFocusCount + 1
              : state.timer.completedFocusCount,
          },
        })),
    }),
    {
      name: 'levup.focusTimer',
      partialize: (state) => ({
        ownerUserId: state.ownerUserId,
        timer: state.timer,
        config: state.config,
        soundEnabled: state.soundEnabled,
      }),
    },
  ),
);
