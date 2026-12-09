import { z } from 'zod';

export const exerciseTypeSchema = z.enum(['weightlifting', 'bodyweight']);

export const createExerciseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Exercise name is required.')
    .max(80, 'Exercise name must be 80 characters or fewer.'),
  exercise_type: exerciseTypeSchema,
});

export const updateExerciseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Exercise name is required.')
    .max(80, 'Exercise name must be 80 characters or fewer.')
    .optional(),
  exercise_type: exerciseTypeSchema.optional(),
  is_archived: z.boolean().optional(),
});

export const workoutSetInputSchema = z
  .object({
    exercise_id: z.string().uuid('Please select an exercise.'),
    set_order: z.number().int().min(1),
    reps: z.number().int().positive('Reps must be greater than 0.').nullable(),
    weight_kg: z.number().min(0, 'Weight cannot be negative.').nullable(),
    duration_seconds: z.number().int().positive('Hold duration must be greater than 0.').nullable(),
  })
  .refine((s) => s.reps !== null || s.duration_seconds !== null, {
    message: 'Each set must include reps or hold duration.',
  });

export const workoutInputSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().max(140, 'Title must be 140 characters or fewer.').default(''),
  notes: z.string().trim().max(2000, 'Notes must be 2000 characters or fewer.').default(''),
  performed_at: z.string().datetime({ offset: true }),
  sets: z.array(workoutSetInputSchema).min(1, 'Add at least one set to log a workout.'),
});

export type CreateExerciseInput = z.infer<typeof createExerciseSchema>;
export type UpdateExerciseInput = z.infer<typeof updateExerciseSchema>;
export type WorkoutSetInput = z.infer<typeof workoutSetInputSchema>;
export type WorkoutInput = z.input<typeof workoutInputSchema>;
