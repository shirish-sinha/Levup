import { requireSupabaseClient } from '@/infrastructure/supabase/client';
import type { TaskEventRow, TaskRow } from '@/infrastructure/supabase/types';
import { RevisionConflictError } from '@/shared/utils/conflict';
import {
  createTaskSchema,
  updateTaskSchema,
  type CreateTaskInput,
  type UpdateTaskInput,
} from './validation';

export async function listTasks(userId: string): Promise<TaskRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function listTaskEvents(userId: string, taskId: string): Promise<TaskEventRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('task_events')
    .select('*')
    .eq('user_id', userId)
    .eq('task_id', taskId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function createTask(userId: string, input: CreateTaskInput): Promise<TaskRow> {
  const validated = createTaskSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase
    .from('tasks')
    .insert({
      user_id: userId,
      title: validated.title,
      description: validated.description,
      priority: validated.priority,
      size: validated.size,
      due_at: validated.due_at,
      status: validated.status,
      project_id: validated.project_id,
      milestone_id: validated.milestone_id,
      parent_task_id: validated.parent_task_id,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function updateTask(
  userId: string,
  taskId: string,
  expectedRevision: number,
  input: UpdateTaskInput,
): Promise<TaskRow> {
  const validated = updateTaskSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase
    .from('tasks')
    .update(validated)
    .eq('id', taskId)
    .eq('user_id', userId)
    .eq('revision', expectedRevision)
    .select('*');

  if (error) {
    throw new Error(error.message);
  }

  const updated = data?.[0];
  if (!updated) {
    const { data: latest } = await supabase
      .from('tasks')
      .select('*')
      .eq('id', taskId)
      .eq('user_id', userId)
      .maybeSingle();

    throw new RevisionConflictError<TaskRow>({
      entityType: 'task',
      entityId: taskId,
      expectedRevision,
      serverRecord: latest ?? null,
    });
  }

  return updated;
}

export async function completeTask(
  userId: string,
  taskId: string,
  expectedRevision: number,
): Promise<TaskRow> {
  return updateTask(userId, taskId, expectedRevision, { status: 'completed' });
}

export async function reopenTask(
  userId: string,
  taskId: string,
  expectedRevision: number,
): Promise<TaskRow> {
  return updateTask(userId, taskId, expectedRevision, { status: 'not_started' });
}

export async function rescheduleTask(
  userId: string,
  taskId: string,
  expectedRevision: number,
  dueAt: string | null,
): Promise<TaskRow> {
  return updateTask(userId, taskId, expectedRevision, { due_at: dueAt });
}

export async function deleteTask(userId: string, taskId: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase
    .from('tasks')
    .delete()
    .eq('id', taskId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
