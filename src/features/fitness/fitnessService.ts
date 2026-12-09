import { requireSupabaseClient } from '@/infrastructure/supabase/client';
import type { ExerciseRow, WorkoutRow, WorkoutSetRow } from '@/infrastructure/supabase/types';
import { RevisionConflictError } from '@/shared/utils/conflict';
import {
  createExerciseSchema,
  updateExerciseSchema,
  workoutInputSchema,
  type CreateExerciseInput,
  type UpdateExerciseInput,
  type WorkoutInput,
} from './validation';

export async function listExercises(userId: string): Promise<ExerciseRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('exercises')
    .select('*')
    .eq('user_id', userId)
    .order('name', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function createExercise(
  userId: string,
  input: CreateExerciseInput,
): Promise<ExerciseRow> {
  const validated = createExerciseSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase
    .from('exercises')
    .insert({
      user_id: userId,
      name: validated.name,
      exercise_type: validated.exercise_type,
      is_archived: false,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('An exercise with this name already exists in your library.');
    }
    throw new Error(error.message);
  }
  return data;
}

export async function updateExercise(
  userId: string,
  exerciseId: string,
  input: UpdateExerciseInput,
): Promise<ExerciseRow> {
  const validated = updateExerciseSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase
    .from('exercises')
    .update(validated)
    .eq('id', exerciseId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('An exercise with this name already exists in your library.');
    }
    throw new Error(error.message);
  }
  return data;
}

export async function deleteExercise(userId: string, exerciseId: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase
    .from('exercises')
    .delete()
    .eq('id', exerciseId)
    .eq('user_id', userId);

  if (error) {
    if (error.code === '23503') {
      throw new Error(
        'This exercise has logged sets and cannot be deleted. Archive it instead to keep your workout history.',
      );
    }
    throw new Error(error.message);
  }
}

export async function listWorkouts(userId: string): Promise<WorkoutRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('workouts')
    .select('*')
    .eq('user_id', userId)
    .order('performed_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function listWorkoutSets(userId: string): Promise<WorkoutSetRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('workout_sets')
    .select('*')
    .eq('user_id', userId)
    .order('set_order', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function createWorkout(
  _userId: string,
  input: WorkoutInput,
): Promise<{ workout: WorkoutRow; sets: WorkoutSetRow[] }> {
  const validated = workoutInputSchema.parse(input);
  const workoutId = validated.id ?? crypto.randomUUID();
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase.rpc('save_workout_with_sets', {
    p_workout_id: workoutId,
    p_expected_revision: null,
    p_title: validated.title,
    p_notes: validated.notes,
    p_performed_at: validated.performed_at,
    p_sets: validated.sets.map((s) => ({
      exercise_id: s.exercise_id,
      reps: s.reps,
      weight_kg: s.weight_kg,
      duration_seconds: s.duration_seconds,
    })),
  });

  if (error) {
    throw new Error(error.message);
  }

  return data as { workout: WorkoutRow; sets: WorkoutSetRow[] };
}

export async function updateWorkout(
  userId: string,
  workoutId: string,
  expectedRevision: number,
  input: WorkoutInput,
): Promise<{ workout: WorkoutRow; sets: WorkoutSetRow[] }> {
  const validated = workoutInputSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase.rpc('save_workout_with_sets', {
    p_workout_id: workoutId,
    p_expected_revision: expectedRevision,
    p_title: validated.title,
    p_notes: validated.notes,
    p_performed_at: validated.performed_at,
    p_sets: validated.sets.map((s) => ({
      exercise_id: s.exercise_id,
      reps: s.reps,
      weight_kg: s.weight_kg,
      duration_seconds: s.duration_seconds,
    })),
  });

  if (error) {
    if (error.message.includes('REVISION_CONFLICT')) {
      const { data: latest } = await supabase
        .from('workouts')
        .select('*')
        .eq('id', workoutId)
        .eq('user_id', userId)
        .maybeSingle();

      throw new RevisionConflictError<WorkoutRow>({
        entityType: 'workout',
        entityId: workoutId,
        expectedRevision,
        serverRecord: latest ?? null,
      });
    }
    throw new Error(error.message);
  }

  return data as { workout: WorkoutRow; sets: WorkoutSetRow[] };
}

export async function deleteWorkout(userId: string, workoutId: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase
    .from('workouts')
    .delete()
    .eq('id', workoutId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
