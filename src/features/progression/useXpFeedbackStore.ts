import type { QueryClient } from '@tanstack/react-query';
import { create } from 'zustand';
import type { XpSourceType } from '@/infrastructure/supabase/types';
import { getLevelFromLifetimeXp } from './progressionEngine';
import { fetchLifetimeXp, fetchXpEventForSource } from './progressionService';

interface XpFeedbackState {
  knownLevel: number | null;
  xpToastAmount: number | null;
  levelUpTo: number | null;
  setKnownLevel: (level: number) => void;
  showXpAward: (amount: number, nextLevel: number) => void;
  dismissXpToast: () => void;
  dismissLevelUp: () => void;
  reset: () => void;
}

export const useXpFeedbackStore = create<XpFeedbackState>((set, get) => ({
  knownLevel: null,
  xpToastAmount: null,
  levelUpTo: null,

  setKnownLevel: (level) => {
    if (get().knownLevel === null) {
      set({ knownLevel: level });
    }
  },

  showXpAward: (amount, nextLevel) => {
    const prevLevel = get().knownLevel;
    const leveledUp = prevLevel !== null && nextLevel > prevLevel;
    set({
      knownLevel: nextLevel,
      xpToastAmount: amount > 0 ? amount : null,
      levelUpTo: leveledUp ? nextLevel : get().levelUpTo,
    });
  },

  dismissXpToast: () => set({ xpToastAmount: null }),
  dismissLevelUp: () => set({ levelUpTo: null }),
  reset: () => set({ knownLevel: null, xpToastAmount: null, levelUpTo: null }),
}));

export async function refreshProgressionAndNotify(
  userId: string,
  queryClient: QueryClient,
  sourceType: XpSourceType,
  sourceId: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['xp_lifetime', userId] }),
    queryClient.invalidateQueries({ queryKey: ['xp_daily', userId] }),
    queryClient.invalidateQueries({ queryKey: ['xp_events', userId] }),
  ]);

  try {
    const [event, lifetimeXp] = await Promise.all([
      fetchXpEventForSource(userId, sourceType, sourceId),
      fetchLifetimeXp(userId),
    ]);
    const nextLevel = getLevelFromLifetimeXp(lifetimeXp);
    const awarded = event?.xp_amount ?? 0;
    if (awarded > 0) {
      useXpFeedbackStore.getState().showXpAward(awarded, nextLevel);
    } else {
      useXpFeedbackStore.getState().setKnownLevel(nextLevel);
    }
  } catch {
    // Ignore XP feedback lookup failures so core actions never break.
  }
}
