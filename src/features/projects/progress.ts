import type { MilestoneRow, TaskRow } from '@/infrastructure/supabase/types';

export interface ProjectProgressSummary {
  totalTasks: number;
  completedTasks: number;
  remainingTasks: number;
  totalMilestones: number;
  completedMilestones: number;
}

export function calculateProjectProgress(
  tasks: readonly Pick<TaskRow, 'status' | 'parent_task_id'>[],
  milestones: readonly Pick<MilestoneRow, 'status'>[],
): ProjectProgressSummary {
  const topLevelTasks = tasks.filter((t) => t.parent_task_id === null);
  const totalTasks = topLevelTasks.length;
  const completedTasks = topLevelTasks.filter((t) => t.status === 'completed').length;
  const remainingTasks = totalTasks - completedTasks;

  const totalMilestones = milestones.length;
  const completedMilestones = milestones.filter((m) => m.status === 'completed').length;

  return {
    totalTasks,
    completedTasks,
    remainingTasks,
    totalMilestones,
    completedMilestones,
  };
}
