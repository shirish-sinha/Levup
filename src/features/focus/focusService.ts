import { z } from 'zod';
import { requireSupabaseClient } from '@/infrastructure/supabase/client';
import type {
  FocusSessionRecordStatus,
  FocusSessionRow,
  FocusSessionType,
} from '@/infrastructure/supabase/types';

const recordFocusSessionSchema = z.object({
  id: z.string().uuid().optional(),
  task_id: z.string().uuid().nullable(),
  started_at: z.string().datetime({ offset: true }),
  planned_duration_ms: z.number().int().positive(),
  actual_duration_ms: z.number().int().min(0),
  session_type: z.enum(['focus', 'break']),
  status: z.enum(['completed', 'ended_early']),
});

export interface RecordFocusSessionInput {
  id?: string;
  task_id: string | null;
  started_at: string;
  planned_duration_ms: number;
  actual_duration_ms: number;
  session_type: FocusSessionType;
  status: FocusSessionRecordStatus;
}

export async function listFocusSessions(userId: string): Promise<FocusSessionRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('focus_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function recordFocusSession(
  userId: string,
  input: RecordFocusSessionInput,
): Promise<FocusSessionRow> {
  const validated = recordFocusSessionSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase
    .from('focus_sessions')
    .insert({
      id: validated.id,
      user_id: userId,
      task_id: validated.task_id,
      started_at: validated.started_at,
      planned_duration_ms: validated.planned_duration_ms,
      actual_duration_ms: validated.actual_duration_ms,
      session_type: validated.session_type,
      status: validated.status,
    })
    .select('*')
    .single();

  if (error) {
    // Duplicate primary key on idempotent retry/refresh/second tab: treat as success.
    if (error.code === '23505' && validated.id) {
      const { data: existing, error: fetchError } = await supabase
        .from('focus_sessions')
        .select('*')
        .eq('id', validated.id)
        .eq('user_id', userId)
        .single();

      if (!fetchError && existing) {
        return existing;
      }
    }
    throw new Error(error.message);
  }

  return data;
}
