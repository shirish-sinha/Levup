import { requireSupabaseClient } from '@/infrastructure/supabase/client';
import type { MilestoneRow, ProjectRow } from '@/infrastructure/supabase/types';
import { RevisionConflictError } from '@/shared/utils/conflict';
import {
  createMilestoneSchema,
  createProjectSchema,
  updateMilestoneSchema,
  updateProjectSchema,
  type CreateMilestoneInput,
  type CreateProjectInput,
  type UpdateMilestoneInput,
  type UpdateProjectInput,
} from './validation';

export async function listProjects(userId: string): Promise<ProjectRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function getProjectById(userId: string, projectId: string): Promise<ProjectRow> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .eq('id', projectId)
    .eq('user_id', userId)
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function createProject(
  userId: string,
  input: CreateProjectInput,
): Promise<ProjectRow> {
  const validated = createProjectSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase
    .from('projects')
    .insert({
      user_id: userId,
      name: validated.name,
      description: validated.description,
      status: 'active',
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function updateProject(
  userId: string,
  projectId: string,
  expectedRevision: number,
  input: UpdateProjectInput,
): Promise<ProjectRow> {
  const validated = updateProjectSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase
    .from('projects')
    .update(validated)
    .eq('id', projectId)
    .eq('user_id', userId)
    .eq('revision', expectedRevision)
    .select('*');

  if (error) {
    throw new Error(error.message);
  }

  const updated = data?.[0];
  if (!updated) {
    const { data: latest } = await supabase
      .from('projects')
      .select('*')
      .eq('id', projectId)
      .eq('user_id', userId)
      .maybeSingle();

    throw new RevisionConflictError<ProjectRow>({
      entityType: 'project',
      entityId: projectId,
      expectedRevision,
      serverRecord: latest ?? null,
    });
  }

  return updated;
}

export async function archiveProject(
  userId: string,
  projectId: string,
  expectedRevision: number,
): Promise<ProjectRow> {
  return updateProject(userId, projectId, expectedRevision, { status: 'archived' });
}

export async function deleteProject(userId: string, projectId: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase
    .from('projects')
    .delete()
    .eq('id', projectId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function listMilestones(
  userId: string,
  projectId?: string,
): Promise<MilestoneRow[]> {
  const supabase = requireSupabaseClient();
  let query = supabase
    .from('milestones')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (projectId) {
    query = query.eq('project_id', projectId);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function createMilestone(
  userId: string,
  input: CreateMilestoneInput,
): Promise<MilestoneRow> {
  const validated = createMilestoneSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase
    .from('milestones')
    .insert({
      user_id: userId,
      project_id: validated.project_id,
      title: validated.title,
      description: validated.description,
      status: 'not_started',
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function updateMilestone(
  userId: string,
  milestoneId: string,
  expectedRevision: number,
  input: UpdateMilestoneInput,
): Promise<MilestoneRow> {
  const validated = updateMilestoneSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase
    .from('milestones')
    .update(validated)
    .eq('id', milestoneId)
    .eq('user_id', userId)
    .eq('revision', expectedRevision)
    .select('*');

  if (error) {
    throw new Error(error.message);
  }

  const updated = data?.[0];
  if (!updated) {
    const { data: latest } = await supabase
      .from('milestones')
      .select('*')
      .eq('id', milestoneId)
      .eq('user_id', userId)
      .maybeSingle();

    throw new RevisionConflictError<MilestoneRow>({
      entityType: 'milestone',
      entityId: milestoneId,
      expectedRevision,
      serverRecord: latest ?? null,
    });
  }

  return updated;
}

export async function deleteMilestone(userId: string, milestoneId: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase
    .from('milestones')
    .delete()
    .eq('id', milestoneId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
