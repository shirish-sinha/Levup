import { describe, expect, it } from 'vitest';
import {
  applyDailyXpCap,
  calculateFocusSessionXp,
  calculateSmallTaskAward,
  DAILY_XP_CAP,
  getLevelFromLifetimeXp,
  getLevelProgress,
  MAX_LEVEL,
  MIN_LEVEL,
  XP_AWARDS_CONFIG,
  xpRequiredForLevel,
} from '@/features/progression/progressionEngine';

function formulaExpectedXp(level: number): number {
  if (level <= 1) return 0;
  return Math.floor(74 * Math.pow(level - 1, 1.5));
}

describe('Progression Engine (Formula, Cap, Diminishing Returns)', () => {
  it('computes level thresholds from 74 * (L - 1)^1.5 and clamps to [1, 100]', () => {
    expect(xpRequiredForLevel(0)).toBe(0);
    expect(xpRequiredForLevel(MIN_LEVEL)).toBe(0);

    for (let lvl = MIN_LEVEL; lvl <= MAX_LEVEL; lvl += 1) {
      const expected = formulaExpectedXp(lvl);
      expect(xpRequiredForLevel(lvl)).toBe(expected);
      expect(getLevelFromLifetimeXp(expected)).toBe(lvl);
    }

    expect(xpRequiredForLevel(101)).toBe(formulaExpectedXp(100));
    expect(getLevelFromLifetimeXp(formulaExpectedXp(100) + 500_000)).toBe(100);
  });

  it('reports accurate level progress and Level 100 complete state', () => {
    const start = getLevelProgress(0);
    expect(start.level).toBe(1);
    expect(start.isMaxLevel).toBe(false);
    expect(start.xpIntoLevel).toBe(0);

    const max = getLevelProgress(formulaExpectedXp(100) + 100);
    expect(max.level).toBe(100);
    expect(max.isMaxLevel).toBe(true);
    expect(max.nextLevelThresholdXp).toBeNull();
    expect(max.progressPercent).toBe(100);
  });

  it('applies diminishing returns only to small tasks (1-5 full, 6-10 half, >10 zero)', () => {
    const base = XP_AWARDS_CONFIG.task.small;
    for (let i = 0; i < 5; i += 1) {
      expect(calculateSmallTaskAward(base, i)).toBe(5);
    }
    for (let i = 5; i < 10; i += 1) {
      expect(calculateSmallTaskAward(base, i)).toBe(2);
    }
    expect(calculateSmallTaskAward(base, 10)).toBe(0);
    expect(calculateSmallTaskAward(base, 25)).toBe(0);
  });

  it('calculates proportional focus XP (10 XP / 25 min, rounded down, max 10) and enforces 150 XP daily cap', () => {
    expect(calculateFocusSessionXp(0)).toBe(0);
    expect(calculateFocusSessionXp(12.5 * 60_000)).toBe(5);
    expect(calculateFocusSessionXp(25 * 60_000)).toBe(10);
    expect(calculateFocusSessionXp(60 * 60_000)).toBe(10);

    expect(applyDailyXpCap(40, 100)).toBe(40);
    expect(applyDailyXpCap(40, 130)).toBe(20);
    expect(applyDailyXpCap(40, DAILY_XP_CAP)).toBe(0);
  });
});
