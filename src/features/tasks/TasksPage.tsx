import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, CheckCircle2, Circle, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '@/app/layouts/AppShell';
import { useAuth } from '@/features/auth/useAuth';
import { listMilestones, listProjects } from '@/features/projects/projectService';
import { refreshProgressionAndNotify } from '@/features/progression/useXpFeedbackStore';
import type { TaskRow } from '@/infrastructure/supabase/types';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { ConflictBanner } from '@/shared/components/ConflictBanner';
import { LoadingState } from '@/shared/components/LoadingState';
import { StatusBanner } from '@/shared/components/StatusBanner';
import { isRevisionConflictError } from '@/shared/utils/conflict';
import { TaskCompletionDialog } from './TaskCompletionDialog';
import { TaskForm, type TaskFormValues } from './TaskForm';
import {
  completeTask,
  createTask,
  deleteTask,
  listTasks,
  reopenTask,
  updateTask,
} from './taskService';

type TaskFilter = 'active' | 'completed' | 'all';

const PRIORITY_LABEL: Record<TaskRow['priority'], string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

const STATUS_LABEL: Record<TaskRow['status'], string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
};

export function TasksPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<TaskFilter>('active');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskRow | null>(null);
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingCompleteTask, setPendingCompleteTask] = useState<TaskRow | null>(null);
  const [pendingEditCompletion, setPendingEditCompletion] = useState<{
    taskId: string;
    revision: number;
    values: TaskFormValues;
  } | null>(null);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const [conflictState, setConflictState] = useState<{
    taskId: string;
    pendingValues: TaskFormValues;
    serverRecord: TaskRow;
    message: string;
  } | null>(null);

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

  const invalidateTasks = () => {
    void queryClient.invalidateQueries({ queryKey: ['tasks', user?.id] });
  };

  const createMutation = useMutation({
    mutationFn: (values: TaskFormValues & { parent_task_id?: string | null }) =>
      createTask(user!.id, values),
    onSuccess: () => {
      invalidateTasks();
      setShowCreateForm(false);
      setActionError(null);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Unable to create task.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: (params: { taskId: string; revision: number; values: Partial<TaskFormValues> }) =>
      updateTask(user!.id, params.taskId, params.revision, params.values),
    onSuccess: (updated) => {
      invalidateTasks();
      if (updated.status === 'completed' && user?.id) {
        void refreshProgressionAndNotify(user.id, queryClient, 'task', updated.id);
      }
      setEditingTask(null);
      setPendingEditCompletion(null);
      setCompletionError(null);
      setConflictState(null);
      setActionError(null);
    },
    onError: (err, variables) => {
      if (isRevisionConflictError<TaskRow>(err) && err.serverRecord) {
        setPendingEditCompletion(null);
        setConflictState({
          taskId: variables.taskId,
          pendingValues: {
            title: variables.values.title ?? err.serverRecord.title,
            description: variables.values.description ?? err.serverRecord.description,
            priority: variables.values.priority ?? err.serverRecord.priority,
            size: variables.values.size ?? err.serverRecord.size,
            due_at: variables.values.due_at !== undefined ? variables.values.due_at : err.serverRecord.due_at,
            status: variables.values.status ?? err.serverRecord.status,
            project_id:
              variables.values.project_id !== undefined
                ? variables.values.project_id
                : err.serverRecord.project_id,
            milestone_id:
              variables.values.milestone_id !== undefined
                ? variables.values.milestone_id
                : err.serverRecord.milestone_id,
          },
          serverRecord: err.serverRecord,
          message: err.message,
        });
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to update task.';
        if (pendingEditCompletion) {
          setCompletionError(msg);
        } else {
          setActionError(msg);
        }
      }
    },
  });

  const toggleCompletionMutation = useMutation({
    mutationFn: (task: TaskRow) =>
      task.status === 'completed'
        ? reopenTask(user!.id, task.id, task.revision)
        : completeTask(user!.id, task.id, task.revision),
    onSuccess: (updated) => {
      invalidateTasks();
      if (updated.status === 'completed' && user?.id) {
        void refreshProgressionAndNotify(user.id, queryClient, 'task', updated.id);
      }
      setPendingCompleteTask(null);
      setCompletionError(null);
      setActionError(null);
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Unable to update task status.';
      if (pendingCompleteTask) {
        setCompletionError(msg);
      } else {
        setActionError(msg);
      }
    },
  });

  function handleTaskCompletionClick(task: TaskRow) {
    if (task.status === 'completed') {
      toggleCompletionMutation.mutate(task);
      return;
    }
    setCompletionError(null);
    setPendingCompleteTask(task);
  }

  const deleteMutation = useMutation({
    mutationFn: (taskId: string) => deleteTask(user!.id, taskId),
    onSuccess: () => {
      invalidateTasks();
      setActionError(null);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Unable to delete task.');
    },
  });

  const allTasks = tasksQuery.data ?? [];
  const topLevelTasks = allTasks.filter((t) => t.parent_task_id === null);
  const filteredTasks = topLevelTasks.filter((task) => {
    if (filter === 'active') return task.status !== 'completed';
    if (filter === 'completed') return task.status === 'completed';
    return true;
  });

  const projectNames = new Map((projectsQuery.data ?? []).map((p) => [p.id, p.name]));

  async function handleAddSubtask(parentId: string) {
    const draft = (subtaskDrafts[parentId] ?? '').trim();
    if (!draft) return;
    await createMutation.mutateAsync({
      title: draft,
      description: '',
      priority: 'medium',
      size: 'small',
      due_at: null,
      status: 'not_started',
      project_id: null,
      milestone_id: null,
      parent_task_id: parentId,
    });
    setSubtaskDrafts((prev) => ({ ...prev, [parentId]: '' }));
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-main)]">Tasks</h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Organise what matters at your own pace.
            </p>
          </div>
          <Button onClick={() => setShowCreateForm((prev) => !prev)}>
            {showCreateForm ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{showCreateForm ? 'Close' : 'New task'}</span>
          </Button>
        </div>

        {actionError ? <StatusBanner tone="error">{actionError}</StatusBanner> : null}

        {conflictState ? (
          <ConflictBanner
            message={conflictState.message}
            isBusy={updateMutation.isPending}
            onUseServer={() => {
              setEditingTask(conflictState.serverRecord);
              setConflictState(null);
              invalidateTasks();
            }}
            onOverwriteWithMine={() => {
              updateMutation.mutate({
                taskId: conflictState.taskId,
                revision: conflictState.serverRecord.revision,
                values: conflictState.pendingValues,
              });
            }}
          />
        ) : null}

        {showCreateForm ? (
          <Card className="levup-panel-enter">
            <h2 className="mb-4 text-base font-semibold text-[var(--text-main)]">Add a task</h2>
            <TaskForm
              projects={projectsQuery.data ?? []}
              milestones={milestonesQuery.data ?? []}
              isSubmitting={createMutation.isPending}
              onSubmit={(values) => {
                createMutation.mutate(values);
              }}
              onCancel={() => setShowCreateForm(false)}
            />
          </Card>
        ) : null}

        {editingTask ? (
          <Card elevated>
            <h2 className="mb-4 text-base font-semibold text-[var(--text-main)]">
              Edit task: {editingTask.title}
            </h2>
            <TaskForm
              key={`${editingTask.id}-${editingTask.revision}`}
              initialTask={editingTask}
              projects={projectsQuery.data ?? []}
              milestones={milestonesQuery.data ?? []}
              isSubmitting={updateMutation.isPending}
              onSubmit={(values) => {
                if (editingTask.status !== 'completed' && values.status === 'completed') {
                  setCompletionError(null);
                  setPendingEditCompletion({
                    taskId: editingTask.id,
                    revision: editingTask.revision,
                    values,
                  });
                  return;
                }
                updateMutation.mutate({
                  taskId: editingTask.id,
                  revision: editingTask.revision,
                  values,
                });
              }}
              onCancel={() => setEditingTask(null)}
            />
          </Card>
        ) : null}

        <div className="flex items-center gap-2" role="tablist" aria-label="Filter tasks">
          {(['active', 'completed', 'all'] as const).map((tab) => (
            <Button
              key={tab}
              role="tab"
              aria-selected={filter === tab}
              variant={filter === tab ? 'primary' : 'secondary'}
              onClick={() => setFilter(tab)}
              className="capitalize"
            >
              {tab}
            </Button>
          ))}
        </div>

        {tasksQuery.isLoading ? <LoadingState message="Loading tasks…" /> : null}

        {tasksQuery.isError ? (
          <StatusBanner tone="error" title="Could not load tasks">
            {tasksQuery.error instanceof Error ? tasksQuery.error.message : 'Unable to fetch tasks.'}
          </StatusBanner>
        ) : null}

        {!tasksQuery.isLoading && !tasksQuery.isError && filteredTasks.length === 0 ? (
          <Card className="levup-panel-enter">
            <p className="text-sm text-[var(--text-secondary)]">
              {filter === 'completed'
                ? 'No completed tasks yet.'
                : 'No tasks here yet. Add one whenever you are ready.'}
            </p>
          </Card>
        ) : null}

        <div className="flex flex-col gap-3">
          {filteredTasks.map((task) => {
            const subtasks = allTasks.filter((t) => t.parent_task_id === task.id);
            const projectName = task.project_id ? projectNames.get(task.project_id) : null;
            const isCompleted = task.status === 'completed';

            return (
              <Card key={task.id} interactive className="levup-task-card flex flex-col gap-3 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => handleTaskCompletionClick(task)}
                      aria-label={
                        isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`
                      }
                      className="levup-check-btn mt-0.5 rounded-full text-[var(--accent-primary)] hover:opacity-85"
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="levup-check-done h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Circle className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                    <div>
                      <h3
                        className={`text-base font-medium ${
                          isCompleted
                            ? 'text-[var(--text-secondary)] line-through'
                            : 'text-[var(--text-main)]'
                        }`}
                      >
                        {task.title}
                      </h3>
                      {task.description ? (
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          {task.description}
                        </p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 font-medium text-[var(--text-main)]">
                          {PRIORITY_LABEL[task.priority]}
                        </span>
                        <span>{STATUS_LABEL[task.status]}</span>
                        {projectName ? (
                          <span className="rounded-md bg-[var(--highlight)] px-2 py-0.5 font-medium text-[var(--highlight-fg)]">
                            {projectName}
                          </span>
                        ) : null}
                        {task.due_at ? (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                            {new Date(task.due_at).toLocaleString()}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {isCompleted ? (
                      <Button
                        variant="ghost"
                        onClick={() => toggleCompletionMutation.mutate(task)}
                        aria-label={`Reopen ${task.title}`}
                        className="px-2.5 py-1.5 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Reopen</span>
                      </Button>
                    ) : null}
                    <Button
                      variant="ghost"
                      onClick={() => setEditingTask(task)}
                      aria-label={`Edit ${task.title}`}
                      className="px-2.5 py-1.5"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => deleteMutation.mutate(task.id)}
                      aria-label={`Delete ${task.title}`}
                      className="px-2.5 py-1.5 text-[var(--status-error-text)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                {/* Subtasks */}
                <div className="ml-8 flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-3">
                  {subtasks.map((sub) => (
                    <div key={sub.id} className="flex items-center justify-between gap-2 text-sm">
                      <button
                        type="button"
                        onClick={() => handleTaskCompletionClick(sub)}
                        aria-label={
                          sub.status === 'completed'
                            ? `Reopen subtask ${sub.title}`
                            : `Complete subtask ${sub.title}`
                        }
                        className="levup-check-btn flex items-center gap-2 text-left"
                      >
                        {sub.status === 'completed' ? (
                          <CheckCircle2
                            className="h-4 w-4 text-[var(--accent-primary)]"
                            aria-hidden="true"
                          />
                        ) : (
                          <Circle
                            className="h-4 w-4 text-[var(--text-secondary)]"
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={
                            sub.status === 'completed'
                              ? 'text-[var(--text-secondary)] line-through'
                              : 'text-[var(--text-main)]'
                          }
                        >
                          {sub.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(sub.id)}
                        aria-label={`Delete subtask ${sub.title}`}
                        className="text-xs text-[var(--text-secondary)] hover:text-[var(--status-error-text)]"
                      >
                        Remove
                      </button>
                    </div>
                  ))}

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label={`Add subtask for ${task.title}`}
                      value={subtaskDrafts[task.id] ?? ''}
                      onChange={(e) =>
                        setSubtaskDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddSubtask(task.id);
                        }
                      }}
                      placeholder="Add a smaller step…"
                      className="flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-main)] placeholder:text-[var(--text-secondary)]"
                    />
                    <Button
                      variant="secondary"
                      onClick={() => void handleAddSubtask(task.id)}
                      className="px-2.5 py-1.5 text-xs"
                    >
                      Add step
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      <TaskCompletionDialog
        taskTitle={pendingCompleteTask?.title ?? pendingEditCompletion?.values.title ?? null}
        open={Boolean(pendingCompleteTask || pendingEditCompletion)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingCompleteTask(null);
            setPendingEditCompletion(null);
            setCompletionError(null);
          }
        }}
        isPending={toggleCompletionMutation.isPending || updateMutation.isPending}
        error={completionError}
        onConfirm={() => {
          if (pendingCompleteTask) {
            toggleCompletionMutation.mutate(pendingCompleteTask);
          } else if (pendingEditCompletion) {
            updateMutation.mutate({
              taskId: pendingEditCompletion.taskId,
              revision: pendingEditCompletion.revision,
              values: pendingEditCompletion.values,
            });
          }
        }}
      />
    </AppShell>
  );
}
