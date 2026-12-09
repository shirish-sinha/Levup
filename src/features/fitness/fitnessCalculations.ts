import type { ExerciseRow, WorkoutRow, WorkoutSetRow } from '@/infrastructure/supabase/types';

export interface FitnessConsistencySummary {
  workoutsThisWeek: number;
  workoutsThisMonth: number;
}

export interface ExerciseTrendPoint {
  workoutId: string;
  performedAt: string;
  dateLabel: string;
  maxWeightKg: number;
  volumeKg: number;
  totalReps: number;
  maxDurationSeconds: number;
}

export interface ExerciseProgressSummary {
  exercise: ExerciseRow;
  totalSets: number;
  bestWeightKg: number | null;
  totalVolumeKg: number;
  totalReps: number;
  bestDurationSeconds: number | null;
  personalBestSetId: string | null;
  trendPoints: ExerciseTrendPoint[];
}

const WEEKDAY_OFFSET_FROM_MONDAY: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6,
};

function getZonedDateParts(
  date: Date,
  timeZone: string,
): { year: number; month: number; day: number; dateKey: string; weekdayOffset: number } {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
    });
  } catch {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
    });
  }

  const parts = formatter.formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? '1970');
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    year,
    month,
    day,
    dateKey,
    weekdayOffset: WEEKDAY_OFFSET_FROM_MONDAY[weekday] ?? 0,
  };
}

export function calculateConsistencySummary(
  workouts: readonly Pick<WorkoutRow, 'performed_at'>[],
  now: Date = new Date(),
  timeZone: string = 'UTC',
): FitnessConsistencySummary {
  const nowParts = getZonedDateParts(now, timeZone);
  const mondayUtc = new Date(Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day));
  mondayUtc.setUTCDate(mondayUtc.getUTCDate() - nowParts.weekdayOffset);
  const mondayKey = `${mondayUtc.getUTCFullYear()}-${String(mondayUtc.getUTCMonth() + 1).padStart(
    2,
    '0',
  )}-${String(mondayUtc.getUTCDate()).padStart(2, '0')}`;

  let workoutsThisWeek = 0;
  let workoutsThisMonth = 0;

  for (const workout of workouts) {
    const dt = new Date(workout.performed_at);
    if (Number.isNaN(dt.getTime())) continue;

    const wParts = getZonedDateParts(dt, timeZone);
    if (wParts.dateKey >= mondayKey && wParts.dateKey <= nowParts.dateKey) {
      workoutsThisWeek += 1;
    }
    if (wParts.year === nowParts.year && wParts.month === nowParts.month) {
      workoutsThisMonth += 1;
    }
  }

  return {
    workoutsThisWeek,
    workoutsThisMonth,
  };
}

export function calculateExerciseProgress(
  exercise: ExerciseRow,
  workouts: readonly WorkoutRow[],
  sets: readonly WorkoutSetRow[],
): ExerciseProgressSummary {
  const workoutMap = new Map(workouts.map((w) => [w.id, w]));
  const matchingSets = sets.filter((s) => s.exercise_id === exercise.id && workoutMap.has(s.workout_id));

  let bestWeightKg: number | null = null;
  let totalVolumeKg = 0;
  let totalReps = 0;
  let bestDurationSeconds: number | null = null;
  let personalBestSetId: string | null = null;
  let bestScore = -1;

  const byWorkout = new Map<
    string,
    {
      workout: WorkoutRow;
      maxWeightKg: number;
      volumeKg: number;
      totalReps: number;
      maxDurationSeconds: number;
    }
  >();

  for (const set of matchingSets) {
    const reps = set.reps ?? 0;
    const weight = set.weight_kg ?? 0;
    const duration = set.duration_seconds ?? 0;

    totalReps += reps;
    if (set.weight_kg !== null && set.reps !== null) {
      totalVolumeKg += reps * weight;
    }
    if (set.weight_kg !== null && (bestWeightKg === null || set.weight_kg > bestWeightKg)) {
      bestWeightKg = set.weight_kg;
    }
    if (
      set.duration_seconds !== null &&
      (bestDurationSeconds === null || set.duration_seconds > bestDurationSeconds)
    ) {
      bestDurationSeconds = set.duration_seconds;
    }

    const score =
      exercise.exercise_type === 'weightlifting'
        ? weight * 10_000 + reps
        : Math.max(reps, duration);

    if (score > bestScore) {
      bestScore = score;
      personalBestSetId = set.id;
    }

    const workout = workoutMap.get(set.workout_id)!;
    const existing = byWorkout.get(set.workout_id) ?? {
      workout,
      maxWeightKg: 0,
      volumeKg: 0,
      totalReps: 0,
      maxDurationSeconds: 0,
    };

    existing.maxWeightKg = Math.max(existing.maxWeightKg, weight);
    existing.volumeKg += reps * weight;
    existing.totalReps += reps;
    existing.maxDurationSeconds = Math.max(existing.maxDurationSeconds, duration);
    byWorkout.set(set.workout_id, existing);
  }

  const trendPoints: ExerciseTrendPoint[] = Array.from(byWorkout.values())
    .sort(
      (a, b) =>
        new Date(a.workout.performed_at).getTime() - new Date(b.workout.performed_at).getTime(),
    )
    .map((entry) => ({
      workoutId: entry.workout.id,
      performedAt: entry.workout.performed_at,
      dateLabel: new Date(entry.workout.performed_at).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      }),
      maxWeightKg: entry.maxWeightKg,
      volumeKg: Math.round(entry.volumeKg * 100) / 100,
      totalReps: entry.totalReps,
      maxDurationSeconds: entry.maxDurationSeconds,
    }));

  return {
    exercise,
    totalSets: matchingSets.length,
    bestWeightKg,
    totalVolumeKg: Math.round(totalVolumeKg * 100) / 100,
    totalReps,
    bestDurationSeconds,
    personalBestSetId,
    trendPoints,
  };
}
