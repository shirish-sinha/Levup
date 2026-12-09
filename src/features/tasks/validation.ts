import { z } from 'zod';

export const taskPrioritySchema = z.enum(['low', 'medium', 'high']);
export const taskSizeSchema = z.enum(['small', 'medium', 'large']);
export const taskStatusSchema = z.enum(['not_started', 'in_progress', 'completed']);

export const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Task title is required.')
    .max(180, 'Task title must be 180 characters or fewer.'),
  description: z
    .string()
    .trim()
    .max(2000, 'Description must be 2000 characters or fewer.')
    .optional()
    .default(''),
  priority: taskPrioritySchema.optional().default('medium'),
  size: taskSizeSchema.optional().default('small'),
  due_at: z.string().datetime({ offset: true }).nullable().optional().default(null),
  status: taskStatusSchema.optional().default('not_started'),
  project_id: z.string().uuid().nullable().optional().default(null),
  milestone_id: z.string().uuid().nullable().optional().default(null),
  parent_task_id: z.string().uuid().nullable().optional().default(null),
});

export const updateTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Task title is required.')
    .max(180, 'Task title must be 180 characters or fewer.')
    .optional(),
  description: z
    .string()
    .trim()
    .max(2000, 'Description must be 2000 characters or fewer.')
    .optional(),
  priority: taskPrioritySchema.optional(),
  size: taskSizeSchema.optional(),
  due_at: z.string().datetime({ offset: true }).nullable().optional(),
  status: taskStatusSchema.optional(),
  project_id: z.string().uuid().nullable().optional(),
  milestone_id: z.string().uuid().nullable().optional(),
});

export type CreateTaskInput = z.input<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
