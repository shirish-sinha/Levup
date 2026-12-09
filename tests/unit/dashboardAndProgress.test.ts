import { describe, expect, it } from 'vitest';
import { buildDashboardSummary } from '@/features/dashboard/dashboardCalculations';
import { calculateProjectProgress } from '@/features/projects/progress';
import { createMilestoneSchema, createProjectSchema } from '@/features/projects/validation';
import { createTaskSchema } from '@/features/tasks/validation';
import type { MilestoneRow, ProjectRow, TaskRow } from '@/infrastructure/supabase/types';

const nowIso = '2026-12-09T12:00:00.000Z';

function makeTask(overrides: Partial<TaskRow>): TaskRow {
  return {
    id: 'task-1',
    user_id: 'user-1',
    project_id: null,
    milestone_id: null,
    parent_task_id: null,
    title: 'Sample task',
    description: '',
    priority: 'medium',
    size: 'small',
    due_at: null,
    status: 'not_started',
    completed_at: null,
    revision: 1,
    created_at: nowIso,
    updated_at: nowIso,
    ...overrides,
  };
}

function makeProject(overrides: Partial<ProjectRow>): ProjectRow {
  return {
    id: 'proj-1',
    user_id: 'user-1',
    name: 'Project Alpha',
    description: '',
    status: 'active',
    revision: 1,
    created_at: nowIso,
    updated_at: nowIso,
    ...overrides,
  };
}

function makeMilestone(overrides: Partial<MilestoneRow>): MilestoneRow {
  return {
    id: 'ms-1',
    user_id: 'user-1',
    project_id: 'proj-1',
    title: 'Milestone 1',
    description: '',
    status: 'not_started',
    completed_at: null,
    completion_history: [],
    revision: 1,
    created_at: nowIso,
    updated_at: nowIso,
    ...overrides,
  };
}

describe('Project progress & dashboard calculations', () => {
  it('computes task and milestone counts excluding subtasks from top-level task totals', () => {
    const tasks = [
      makeTask({ id: 't1', status: 'completed' }),
      makeTask({ id: 't2', status: 'in_progress' }),
      makeTask({ id: 't3', status: 'not_started', parent_task_id: 't2' }),
    ];
    const milestones = [
      makeMilestone({ id: 'm1', status: 'completed' }),
      makeMilestone({ id: 'm2', status: 'not_started' }),
    ];

    expect(calculateProjectProgress(tasks, milestones)).toEqual({
      totalTasks: 2,
      completedTasks: 1,
      remainingTasks: 1,
      totalMilestones: 2,
      completedMilestones: 1,
    });
  });

  it('categorizes today tasks, upcoming tasks, completed count, and active projects', () => {
    const now = new Date('2026-12-09T10:00:00');
    const tasks = [
      makeTask({ id: 'today', title: 'Today', due_at: '2026-12-09T18:00:00' }),
      makeTask({ id: 'upcoming', title: 'Tomorrow', due_at: '2026-12-10T09:00:00' }),
      makeTask({ id: 'done', title: 'Done', status: 'completed', due_at: '2026-12-09T09:00:00' }),
      makeTask({ id: 'sub', parent_task_id: 'today', status: 'completed' }),
    ];
    const projects = [
      makeProject({ id: 'proj-1', status: 'active' }),
      makeProject({ id: 'proj-2', status: 'archived' }),
    ];
    const milestones = [makeMilestone({ project_id: 'proj-1', status: 'completed' })];

    const summary = buildDashboardSummary({ tasks, projects, milestones, now });

    expect(summary.todayTasks.map((t) => t.id)).toEqual(['today']);
    expect(summary.upcomingTasks.map((t) => t.id)).toEqual(['upcoming']);
    expect(summary.completedTaskCount).toBe(1);
    expect(summary.activeProjects.map((p) => p.id)).toEqual(['proj-1']);
    expect(summary.projectSummaries[0]?.progress.completedMilestones).toBe(1);
  });

  it('validates task, project, and milestone schemas', () => {
    expect(createTaskSchema.safeParse({ title: '   ' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Write spec', priority: 'high' }).success).toBe(true);
    expect(createProjectSchema.safeParse({ name: '' }).success).toBe(false);
    expect(
      createMilestoneSchema.safeParse({
        project_id: '11111111-1111-4111-8111-111111111111',
        title: 'Beta',
      }).success,
    ).toBe(true);
  });
});
