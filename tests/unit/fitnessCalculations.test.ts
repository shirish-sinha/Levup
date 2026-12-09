import { describe, expect, it } from 'vitest';
import {
  calculateConsistencySummary,
  calculateExerciseProgress,
} from '@/features/fitness/fitnessCalculations';
import {
  createExerciseSchema,
  workoutInputSchema,
  workoutSetInputSchema,
} from '@/features/fitness/validation';
import type { ExerciseRow, WorkoutRow, WorkoutSetRow } from '@/infrastructure/supabase/types';

describe('Fitness progress calculations, consistency, and validation', () => {
  const squat: ExerciseRow = {
    id: '11111111-1111-4111-8111-111111111111',
    user_id: 'u1',
    name: 'Squat',
    exercise_type: 'weightlifting',
    is_archived: false,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };

  const plank: ExerciseRow = {
    id: '22222222-2222-4222-8222-222222222222',
    user_id: 'u1',
    name: 'Plank',
    exercise_type: 'bodyweight',
    is_archived: false,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };

  const w1: WorkoutRow = {
    id: 'w1',
    user_id: 'u1',
    title: 'Day 1',
    notes: '',
    performed_at: '2026-12-07T10:00:00',
    revision: 1,
    created_at: '2026-12-07T10:00:00',
    updated_at: '2026-12-07T10:00:00',
  };

  const w2: WorkoutRow = {
    id: 'w2',
    user_id: 'u1',
    title: 'Day 2',
    notes: '',
    performed_at: '2026-12-09T10:00:00',
    revision: 1,
    created_at: '2026-12-09T10:00:00',
    updated_at: '2026-12-09T10:00:00',
  };

  it('computes best weight, total volume, total reps, PB set, and chronological trend points', () => {
    const sets: WorkoutSetRow[] = [
      {
        id: 's1',
        user_id: 'u1',
        workout_id: 'w1',
        exercise_id: squat.id,
        set_order: 1,
        reps: 5,
        weight_kg: 80,
        duration_seconds: null,
        created_at: '2026-12-07T10:05:00',
      },
      {
        id: 's2',
        user_id: 'u1',
        workout_id: 'w2',
        exercise_id: squat.id,
        set_order: 1,
        reps: 5,
        weight_kg: 90,
        duration_seconds: null,
        created_at: '2026-12-09T10:05:00',
      },
      {
        id: 's3',
        user_id: 'u1',
        workout_id: 'w2',
        exercise_id: plank.id,
        set_order: 2,
        reps: null,
        weight_kg: null,
        duration_seconds: 60,
        created_at: '2026-12-09T10:10:00',
      },
    ];

    const squatProgress = calculateExerciseProgress(squat, [w2, w1], sets);
    expect(squatProgress.bestWeightKg).toBe(90);
    expect(squatProgress.totalVolumeKg).toBe(5 * 80 + 5 * 90);
    expect(squatProgress.totalReps).toBe(10);
    expect(squatProgress.personalBestSetId).toBe('s2');
    expect(squatProgress.trendPoints.map((p) => p.workoutId)).toEqual(['w1', 'w2']);

    const plankProgress = calculateExerciseProgress(plank, [w2, w1], sets);
    expect(plankProgress.bestDurationSeconds).toBe(60);
    expect(plankProgress.personalBestSetId).toBe('s3');
  });

  it('calculates weekly and monthly workout consistency counts without streaks', () => {
    const now = new Date('2026-12-09T15:00:00');
    const olderThisMonth: WorkoutRow = {
      ...w1,
      id: 'w0',
      performed_at: '2026-12-02T10:00:00',
    };

    expect(calculateConsistencySummary([olderThisMonth, w1, w2], now, 'UTC')).toEqual({
      workoutsThisWeek: 2,
      workoutsThisMonth: 3,
    });
  });

  it('respects user profile timezone for weekly boundaries', () => {
    // 2026-12-07T02:00:00Z is Monday 02:00 UTC, but Sunday 21:00 (Dec 6) in America/New_York
    const boundaryWorkout: WorkoutRow = {
      ...w1,
      id: 'w-tz',
      performed_at: '2026-12-07T02:00:00.000Z',
    };
    const mondayAfternoonUtc = new Date('2026-12-07T15:00:00.000Z');

    expect(
      calculateConsistencySummary([boundaryWorkout], mondayAfternoonUtc, 'UTC').workoutsThisWeek,
    ).toBe(1);
    expect(
      calculateConsistencySummary([boundaryWorkout], mondayAfternoonUtc, 'America/New_York')
        .workoutsThisWeek,
    ).toBe(0);
  });

  it('validates exercise, workout set, and workout schemas', () => {
    expect(createExerciseSchema.safeParse({ name: '  ', exercise_type: 'weightlifting' }).success).toBe(
      false,
    );
    expect(
      workoutSetInputSchema.safeParse({
        exercise_id: squat.id,
        set_order: 1,
        reps: null,
        weight_kg: null,
        duration_seconds: null,
      }).success,
    ).toBe(false);
    expect(
      workoutSetInputSchema.safeParse({
        exercise_id: squat.id,
        set_order: 1,
        reps: 5,
        weight_kg: -10,
        duration_seconds: null,
      }).success,
    ).toBe(false);
    expect(
      workoutInputSchema.safeParse({
        title: 'Leg day',
        notes: '',
        performed_at: '2026-12-09T10:00:00.000Z',
        sets: [
          {
            exercise_id: squat.id,
            set_order: 1,
            reps: 8,
            weight_kg: 60,
            duration_seconds: null,
          },
        ],
      }).success,
    ).toBe(true);
  });
});
