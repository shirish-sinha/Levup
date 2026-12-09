import type { MilestoneRow, ProjectRow, TaskRow } from '@/infrastructure/supabase/types';
import { calculateProjectProgress, type ProjectProgressSummary } from '@/features/projects/progress';

export interface ProjectDashboardSummary {
  project: ProjectRow;
  progress: ProjectProgressSummary;
}

export interface DashboardSummary {
  todayTasks: TaskRow[];
  upcomingTasks: TaskRow[];
  completedTaskCount: number;
  activeProjects: ProjectRow[];
  projectSummaries: ProjectDashboardSummary[];
}

function getLocalDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildDashboardSummary(params: {
  tasks: readonly TaskRow[];
  projects: readonly ProjectRow[];
  milestones: readonly MilestoneRow[];
  now?: Date;
}): DashboardSummary {
  const now = params.now ?? new Date();
  const todayKey = getLocalDateKey(now);

  const topLevelTasks = params.tasks.filter((t) => t.parent_task_id === null);
  const activeTasks = topLevelTasks.filter((t) => t.status !== 'completed');
  const completedTaskCount = topLevelTasks.filter((t) => t.status === 'completed').length;

  const todayTasks: TaskRow[] = [];
  const upcomingTasks: TaskRow[] = [];

  for (const task of activeTasks) {
    if (!task.due_at) continue;
    const dueKey = getLocalDateKey(task.due_at);
    if (dueKey <= todayKey) {
      todayTasks.push(task);
    } else {
      upcomingTasks.push(task);
    }
  }

  upcomingTasks.sort((a, b) => {
    const aTime = a.due_at ? new Date(a.due_at).getTime() : 0;
    const bTime = b.due_at ? new Date(b.due_at).getTime() : 0;
    return aTime - bTime;
  });

  const activeProjects = params.projects.filter((p) => p.status === 'active');

  const projectSummaries = activeProjects.map((project) => {
    const projectTasks = params.tasks.filter((t) => t.project_id === project.id);
    const projectMilestones = params.milestones.filter((m) => m.project_id === project.id);
    return {
      project,
      progress: calculateProjectProgress(projectTasks, projectMilestones),
    };
  });

  return {
    todayTasks,
    upcomingTasks,
    completedTaskCount,
    activeProjects,
    projectSummaries,
  };
}
