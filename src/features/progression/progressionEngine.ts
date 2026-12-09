export const MIN_LEVEL = 1;
export const MAX_LEVEL = 100;
export const DAILY_XP_CAP = 150;

export const XP_AWARDS_CONFIG = {
  task: {
    small: 5,
    medium: 15,
    large: 30,
  },
  milestone: 50,
  focus: {
    xpPer25Minutes: 10,
    maxPerSession: 10,
    referenceDurationMs: 25 * 60_000,
  },
  workout: {
    firstOfDay: 40,
    subsequentSameDay: 0,
  },
  smallTaskDiminishingReturns: {
    fullAwardsCount: 5,
    halfAwardsMaxCount: 10,
  },
} as const;

export interface LevelProgressSummary {
  level: number;
  lifetimeXp: number;
  isMaxLevel: boolean;
  currentLevelThresholdXp: number;
  nextLevelThresholdXp: number | null;
  xpIntoLevel: number;
  xpRequiredThisLevel: number;
  progressPercent: number;
}

/**
 * Authoritative Level-to-XP formula: XP(L) = 74 * (L - 1)^1.5
 * Clamped to [1, 100].
 */
export function xpRequiredForLevel(level: number): number {
  const clamped = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.floor(level)));
  if (clamped <= MIN_LEVEL) return 0;
  return Math.floor(74 * Math.pow(clamped - 1, 1.5));
}

export function getLevelFromLifetimeXp(lifetimeXp: number): number {
  const safeXp = Math.max(0, Math.floor(lifetimeXp));
  let current = MIN_LEVEL;
  for (let lvl = MIN_LEVEL + 1; lvl <= MAX_LEVEL; lvl += 1) {
    if (safeXp >= xpRequiredForLevel(lvl)) {
      current = lvl;
    } else {
      break;
    }
  }
  return current;
}

export function getLevelProgress(lifetimeXp: number): LevelProgressSummary {
  const safeXp = Math.max(0, Math.floor(lifetimeXp));
  const level = getLevelFromLifetimeXp(safeXp);
  const currentLevelThresholdXp = xpRequiredForLevel(level);
  const isMaxLevel = level >= MAX_LEVEL;

  if (isMaxLevel) {
    return {
      level: MAX_LEVEL,
      lifetimeXp: safeXp,
      isMaxLevel: true,
      currentLevelThresholdXp,
      nextLevelThresholdXp: null,
      xpIntoLevel: safeXp - currentLevelThresholdXp,
      xpRequiredThisLevel: 0,
      progressPercent: 100,
    };
  }

  const nextLevelThresholdXp = xpRequiredForLevel(level + 1);
  const xpIntoLevel = safeXp - currentLevelThresholdXp;
  const xpRequiredThisLevel = Math.max(1, nextLevelThresholdXp - currentLevelThresholdXp);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((xpIntoLevel / xpRequiredThisLevel) * 100)),
  );

  return {
    level,
    lifetimeXp: safeXp,
    isMaxLevel: false,
    currentLevelThresholdXp,
    nextLevelThresholdXp,
    xpIntoLevel,
    xpRequiredThisLevel,
    progressPercent,
  };
}

export function calculateSmallTaskAward(
  baseXp: number,
  priorSmallTaskAwardsToday: number,
): number {
  const { fullAwardsCount, halfAwardsMaxCount } = XP_AWARDS_CONFIG.smallTaskDiminishingReturns;
  if (priorSmallTaskAwardsToday < fullAwardsCount) {
    return Math.max(0, baseXp);
  }
  if (priorSmallTaskAwardsToday < halfAwardsMaxCount) {
    return Math.floor(Math.max(0, baseXp) / 2);
  }
  return 0;
}

export function calculateFocusSessionXp(actualDurationMs: number): number {
  if (actualDurationMs <= 0) return 0;
  const raw = Math.floor(
    (actualDurationMs / XP_AWARDS_CONFIG.focus.referenceDurationMs) *
      XP_AWARDS_CONFIG.focus.xpPer25Minutes,
  );
  return Math.min(XP_AWARDS_CONFIG.focus.maxPerSession, Math.max(0, raw));
}

export function applyDailyXpCap(rawXp: number, earnedToday: number): number {
  const remaining = Math.max(0, DAILY_XP_CAP - Math.max(0, earnedToday));
  return Math.min(Math.max(0, rawXp), remaining);
}

export function getLocalDateKeyInTimezone(date: Date, timeZone: string = 'UTC'): string {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone.trim() || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  }
  return formatter.format(date);
}
