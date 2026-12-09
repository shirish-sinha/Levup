import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, CheckCircle2, Circle, FolderKanban, ListTodo, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/app/layouts/AppShell';
import { fetchOwnProfile } from '@/features/auth/authService';
import { useAuth } from '@/features/auth/useAuth';
import { listMilestones, listProjects } from '@/features/projects/projectService';
import {
  DAILY_XP_CAP,
  getLevelProgress,
  getLocalDateKeyInTimezone,
} from '@/features/progression/progressionEngine';
import {
  fetchDailyXpTotal,
  fetchLifetimeXp,
  listRecentXpEvents,
} from '@/features/progression/progressionService';
import {
  refreshProgressionAndNotify,
  useXpFeedbackStore,
} from '@/features/progression/useXpFeedbackStore';
import { TaskCompletionDialog } from '@/features/tasks/TaskCompletionDialog';
import { completeTask, listTasks } from '@/features/tasks/taskService';
import type { TaskRow, XpSourceType } from '@/infrastructure/supabase/types';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { LoadingState } from '@/shared/components/LoadingState';
import { StatusBanner } from '@/shared/components/StatusBanner';
import { buildDashboardSummary } from './dashboardCalculations';

const SOURCE_LABELS: Record<XpSourceType, string> = {
  task: 'Task completed',
  milestone: 'Project milestone',
  focus: 'Focus session',
  workout: 'Workout logged',
};

export function DashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [pendingTask, setPendingTask] = useState<TaskRow | null>(null);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const [capNoticeDismissedDate, setCapNoticeDismissedDate] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => fetchOwnProfile(user!.id),
    enabled: Boolean(user?.id),
  });

  const userTimezone = profileQuery.data?.timezone ?? 'UTC';
  const todayKey = getLocalDateKeyInTimezone(new Date(), userTimezone);

  const tasksQuery = useQuery({
    queryKey: ['tasks', user?.id],
    queryFn: () => listTasks(user!.id),
    enabled: Boolean(user?.id),
  });

  const projectsQuery = useQuery({
    queryKey: ['projects', user?.id],
    queryFn: () => listProjects(user!.id),
    enabled: Boolean(user?.id),
  });

  const milestonesQuery = useQuery({
    queryKey: ['milestones', user?.id],
    queryFn: () => listMilestones(user!.id),
    enabled: Boolean(user?.id),
  });

  const lifetimeXpQuery = useQuery({
    queryKey: ['xp_lifetime', user?.id],
    queryFn: () => fetchLifetimeXp(user!.id),
    enabled: Boolean(user?.id),
  });

  const dailyXpQuery = useQuery({
    queryKey: ['xp_daily', user?.id, todayKey],
    queryFn: () => fetchDailyXpTotal(user!.id, todayKey),
    enabled: Boolean(user?.id),
  });

  const xpEventsQuery = useQuery({
    queryKey: ['xp_events', user?.id],
    queryFn: () => listRecentXpEvents(user!.id, 10),
    enabled: Boolean(user?.id),
  });

  const levelProgress = getLevelProgress(lifetimeXpQuery.data ?? 0);
  const dailyEarnedXp = dailyXpQuery.data?.earned_xp ?? 0;

  useEffect(() => {
    if (lifetimeXpQuery.data !== undefined) {
      useXpFeedbackStore.getState().setKnownLevel(levelProgress.level);
    }
  }, [lifetimeXpQuery.data, levelProgress.level]);

  const completeMutation = useMutation({
    mutationFn: (task: TaskRow) => completeTask(user!.id, task.id, task.revision),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['tasks', user?.id] });
      if (user?.id) {
        void refreshProgressionAndNotify(user.id, queryClient, 'task', updated.id);
      }
      setPendingTask(null);
      setCompletionError(null);
    },
    onError: (err) => {
      setCompletionError(err instanceof Error ? err.message : 'Unable to complete task.');
    },
  });

  const isLoading =
    tasksQuery.isLoading || projectsQuery.isLoading || milestonesQuery.isLoading;
  const error = tasksQuery.error ?? projectsQuery.error ?? milestonesQuery.error;

  const summary = buildDashboardSummary({
    tasks: tasksQuery.data ?? [],
    projects: projectsQuery.data ?? [],
    milestones: milestonesQuery.data ?? [],
  });

  const showDailyCapNotice =
    dailyEarnedXp >= DAILY_XP_CAP && capNoticeDismissedDate !== todayKey;

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-main)]">
              {profileQuery.data?.display_name
                ? `Welcome, ${profileQuery.data.display_name}`
                : 'Dashboard'}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              A clear view of today&apos;s tasks, upcoming plans, and steady progress.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary">
              <Link to="/app/tasks">Manage tasks</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link to="/app/projects">View projects</Link>
            </Button>
          </div>
        </div>

        {/* Compact Level & Daily XP Card */}
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--highlight)] px-2.5 py-1 text-xs font-semibold text-[var(--highlight-fg)]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Level {levelProgress.level}</span>
              </span>
              <span className="text-sm font-medium text-[var(--text-main)]">
                {levelProgress.lifetimeXp.toLocaleString()} XP lifetime
              </span>
            </div>
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {dailyEarnedXp} / {DAILY_XP_CAP} XP today
            </span>
          </div>

          {levelProgress.isMaxLevel ? (
            <p className="text-sm font-medium text-[var(--text-main)]">
              Level 100 reached — maximum level complete.
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div
                role="progressbar"
                aria-label="Level XP progress"
                aria-valuenow={levelProgress.xpIntoLevel}
                aria-valuemin={0}
                aria-valuemax={levelProgress.xpRequiredThisLevel}
                className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]"
              >
                <div
                  className="levup-progress-fill h-full rounded-full bg-[var(--highlight)]"
                  style={{ width: `${levelProgress.progressPercent}%` }}
                />
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {levelProgress.xpIntoLevel.toLocaleString()} /{' '}
                {levelProgress.xpRequiredThisLevel.toLocaleString()} XP to Level{' '}
                {levelProgress.level + 1}
              </p>
            </div>
          )}
        </Card>

        {showDailyCapNotice ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-lg border border-[var(--status-info-border)] bg-[var(--status-info-bg)] px-4 py-3 text-sm text-[var(--status-info-text)]"
          >
            <span>
              Today&apos;s {DAILY_XP_CAP} XP daily cap is reached. You can still log activities as
              usual—XP resets at midnight.
            </span>
            <button
              type="button"
              onClick={() => setCapNoticeDismissedDate(todayKey)}
              aria-label="Dismiss daily cap notice"
              className="rounded p-1 hover:bg-[var(--bg-interactive)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {isLoading ? <LoadingState message="Loading your workspace…" /> : null}

        {error ? (
          <StatusBanner tone="error" title="Could not load dashboard">
            {error instanceof Error ? error.message : 'Unable to fetch workspace data.'}
          </StatusBanner>
        ) : null}

        {!isLoading && !error ? (
          <>
            {/* Summary counters */}
            <div className="grid gap-4 sm:grid-cols-3">
              <Card interactive>
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                  <ListTodo className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Due today</span>
                </div>
                <p className="mt-2 text-2xl font-semibold text-[var(--text-main)]">
                  {summary.todayTasks.length}
                </p>
              </Card>

              <Card interactive>
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                  <CheckCircle2
                    className="h-4 w-4 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  <span>Completed tasks</span>
                </div>
                <p className="mt-2 text-2xl font-semibold text-[var(--text-main)]">
                  {summary.completedTaskCount}
                </p>
              </Card>

              <Card interactive>
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                  <FolderKanban
                    className="h-4 w-4 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  <span>Active projects</span>
                </div>
                <p className="mt-2 text-2xl font-semibold text-[var(--text-main)]">
                  {summary.activeProjects.length}
                </p>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Today's Tasks */}
              <Card className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[var(--text-main)]">
                    Today&apos;s tasks
                  </h2>
                  <Link
                    to="/app/tasks"
                    className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
                  >
                    All tasks
                  </Link>
                </div>

                {summary.todayTasks.length === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)]">
                    Nothing due today. Add a due date on a task to surface it here.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {summary.todayTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setCompletionError(null);
                              setPendingTask(task);
                            }}
                            aria-label={`Complete ${task.title}`}
                            className="levup-check-btn text-[var(--accent-primary)]"
                          >
                            <Circle className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <span className="text-sm font-medium text-[var(--text-main)]">
                            {task.title}
                          </span>
                        </div>
                        <span className="text-xs capitalize text-[var(--text-secondary)]">
                          {task.priority}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Upcoming Tasks */}
              <Card className="flex flex-col gap-3">
                <h2 className="text-base font-semibold text-[var(--text-main)]">Upcoming tasks</h2>

                {summary.upcomingTasks.length === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)]">
                    No upcoming scheduled tasks yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {summary.upcomingTasks.slice(0, 6).map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                      >
                        <span className="text-sm font-medium text-[var(--text-main)]">
                          {task.title}
                        </span>
                        {task.due_at ? (
                          <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                            {new Date(task.due_at).toLocaleDateString()}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {/* Active Projects Summary */}
            <Card className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[var(--text-main)]">
                  Active projects &amp; milestones
                </h2>
                <Link
                  to="/app/projects"
                  className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
                >
                  All projects
                </Link>
              </div>

              {summary.projectSummaries.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  No active projects yet. Create one to group tasks and milestones.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {summary.projectSummaries.map(({ project, progress }) => (
                    <Link
                      key={project.id}
                      to={`/app/projects/${project.id}`}
                      className="levup-card-interactive flex flex-col gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 hover:border-[var(--border-strong)]"
                    >
                      <span className="text-sm font-semibold text-[var(--text-main)]">
                        {project.name}
                      </span>
                      <div className="flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]">
                        <span>
                          Tasks: {progress.completedTasks}/{progress.totalTasks} done (
                          {progress.remainingTasks} remaining)
                        </span>
                        <span>
                          Milestones: {progress.completedMilestones}/{progress.totalMilestones}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            {/* Recent XP History */}
            <Card className="flex flex-col gap-3">
              <h2 className="text-base font-semibold text-[var(--text-main)]">Recent XP</h2>

              {xpEventsQuery.isLoading ? <LoadingState message="Loading XP history…" /> : null}

              {xpEventsQuery.isError ? (
                <StatusBanner tone="error" title="Could not load XP history">
                  {xpEventsQuery.error instanceof Error
                    ? xpEventsQuery.error.message
                    : 'Unable to fetch XP history.'}
                </StatusBanner>
              ) : null}

              {!xpEventsQuery.isLoading &&
              !xpEventsQuery.isError &&
              (xpEventsQuery.data ?? []).length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  No XP awards recorded yet. Complete tasks, focus sessions, milestones, or workouts
                  to earn XP.
                </p>
              ) : null}

              {(xpEventsQuery.data ?? []).length > 0 ? (
                <div className="flex flex-col gap-2">
                  {(xpEventsQuery.data ?? []).map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm"
                    >
                      <div>
                        <span className="font-medium text-[var(--text-main)]">
                          {SOURCE_LABELS[ev.source_type]}
                        </span>
                        <span className="ml-2 text-xs text-[var(--text-secondary)]">
                          {new Date(ev.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <span className="font-semibold text-[var(--highlight)]">
                        +{ev.xp_amount} XP
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </Card>
          </>
        ) : null}
      </div>

      <TaskCompletionDialog
        taskTitle={pendingTask?.title ?? null}
        open={Boolean(pendingTask)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingTask(null);
            setCompletionError(null);
          }
        }}
        isPending={completeMutation.isPending}
        error={completionError}
        onConfirm={() => {
          if (pendingTask) {
            completeMutation.mutate(pendingTask);
          }
        }}
      />
    </AppShell>
  );
}
