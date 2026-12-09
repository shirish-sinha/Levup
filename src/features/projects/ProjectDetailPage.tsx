import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArrowLeft, CheckCircle2, Circle, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '@/app/layouts/AppShell';
import { useAuth } from '@/features/auth/useAuth';
import { TaskForm, type TaskFormValues } from '@/features/tasks/TaskForm';
import { refreshProgressionAndNotify } from '@/features/progression/useXpFeedbackStore';
import { createTask, listTasks, updateTask } from '@/features/tasks/taskService';
import type { MilestoneRow, ProjectRow, ProjectStatus } from '@/infrastructure/supabase/types';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { ConflictBanner } from '@/shared/components/ConflictBanner';
import { Input } from '@/shared/components/Input';
import { LoadingState } from '@/shared/components/LoadingState';
import { StatusBanner } from '@/shared/components/StatusBanner';
import { isRevisionConflictError } from '@/shared/utils/conflict';
import { calculateProjectProgress } from './progress';
import {
  archiveProject,
  createMilestone,
  deleteMilestone,
  deleteProject,
  getProjectById,
  listMilestones,
  listProjects,
  updateMilestone,
  updateProject,
} from './projectService';
import { createMilestoneSchema, updateProjectSchema } from './validation';

export function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [isEditingProject, setIsEditingProject] = useState(false);
  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftDesc, setDraftDesc] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<ProjectStatus | null>(null);

  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pendingCompletionValues, setPendingCompletionValues] = useState<{
    name: string;
    description: string;
    status: ProjectStatus;
  } | null>(null);
  const [completionError, setCompletionError] = useState<string | null>(null);

  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDesc, setMilestoneDesc] = useState('');
  const [milestoneError, setMilestoneError] = useState<string | undefined>();
  const [editingMilestone, setEditingMilestone] = useState<MilestoneRow | null>(null);
  const [selectedExistingTaskId, setSelectedExistingTaskId] = useState('');
  const [showNewTaskForm, setShowNewTaskForm] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [projectConflict, setProjectConflict] = useState<{
    serverRecord: ProjectRow;
    pending: { name: string; description: string; status: ProjectStatus };
    message: string;
  } | null>(null);

  const projectQuery = useQuery({
    queryKey: ['project', user?.id, projectId],
    queryFn: () => getProjectById(user!.id, projectId!),
    enabled: Boolean(user?.id && projectId),
  });

  const allProjectsQuery = useQuery({
    queryKey: ['projects', user?.id],
    queryFn: () => listProjects(user!.id),
    enabled: Boolean(user?.id),
  });

  const milestonesQuery = useQuery({
    queryKey: ['milestones', user?.id, projectId],
    queryFn: () => listMilestones(user!.id, projectId),
    enabled: Boolean(user?.id && projectId),
  });

  const tasksQuery = useQuery({
    queryKey: ['tasks', user?.id],
    queryFn: () => listTasks(user!.id),
    enabled: Boolean(user?.id),
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['project', user?.id, projectId] });
    void queryClient.invalidateQueries({ queryKey: ['projects', user?.id] });
    void queryClient.invalidateQueries({ queryKey: ['milestones', user?.id] });
    void queryClient.invalidateQueries({ queryKey: ['tasks', user?.id] });
  };

  const updateProjectMutation = useMutation({
    mutationFn: (params: {
      revision: number;
      values: { name: string; description: string; status: ProjectStatus };
    }) => updateProject(user!.id, projectId!, params.revision, params.values),
    onSuccess: () => {
      invalidateAll();
      setIsEditingProject(false);
      setProjectConflict(null);
      setPendingCompletionValues(null);
      setCompletionError(null);
      setActionError(null);
    },
    onError: (err, variables) => {
      if (isRevisionConflictError<ProjectRow>(err) && err.serverRecord) {
        setPendingCompletionValues(null);
        setProjectConflict({
          serverRecord: err.serverRecord,
          pending: variables.values,
          message: err.message,
        });
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to update project.';
        if (pendingCompletionValues) {
          setCompletionError(msg);
        } else {
          setActionError(msg);
        }
      }
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (revision: number) => archiveProject(user!.id, projectId!, revision),
    onSuccess: () => {
      invalidateAll();
      setActionError(null);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Unable to archive project.');
    },
  });

  const deleteProjectMutation = useMutation({
    mutationFn: () => deleteProject(user!.id, projectId!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', user?.id] });
      void queryClient.invalidateQueries({ queryKey: ['tasks', user?.id] });
      void queryClient.invalidateQueries({ queryKey: ['milestones', user?.id] });
      setShowDeleteDialog(false);
      navigate('/app/projects', { replace: true });
    },
    onError: (err) => {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete project.');
    },
  });

  const createMilestoneMutation = useMutation({
    mutationFn: (input: { project_id: string; title: string; description: string }) =>
      createMilestone(user!.id, input),
    onSuccess: () => {
      invalidateAll();
      setMilestoneTitle('');
      setMilestoneDesc('');
      setActionError(null);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Unable to create milestone.');
    },
  });

  const updateMilestoneMutation = useMutation({
    mutationFn: (params: {
      id: string;
      revision: number;
      patch: { title?: string; description?: string; status?: 'not_started' | 'completed' };
    }) => updateMilestone(user!.id, params.id, params.revision, params.patch),
    onSuccess: (updated) => {
      invalidateAll();
      if (updated.status === 'completed' && user?.id) {
        void refreshProgressionAndNotify(user.id, queryClient, 'milestone', updated.id);
      }
      setEditingMilestone(null);
      setActionError(null);
    },
    onError: (err) => {
      invalidateAll();
      setActionError(err instanceof Error ? err.message : 'Unable to update milestone.');
    },
  });

  const deleteMilestoneMutation = useMutation({
    mutationFn: (id: string) => deleteMilestone(user!.id, id),
    onSuccess: () => {
      invalidateAll();
    },
  });

  const associateTaskMutation = useMutation({
    mutationFn: (params: {
      taskId: string;
      revision: number;
      projectId: string | null;
      milestoneId: string | null;
    }) =>
      updateTask(user!.id, params.taskId, params.revision, {
        project_id: params.projectId,
        milestone_id: params.milestoneId,
      }),
    onSuccess: () => {
      invalidateAll();
      setSelectedExistingTaskId('');
      setActionError(null);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Unable to update task association.');
    },
  });

  const createProjectTaskMutation = useMutation({
    mutationFn: (values: TaskFormValues) => createTask(user!.id, values),
    onSuccess: () => {
      invalidateAll();
      setShowNewTaskForm(false);
    },
  });

  if (projectQuery.isLoading) {
    return (
      <AppShell>
        <LoadingState message="Loading project…" />
      </AppShell>
    );
  }

  if (projectQuery.isError || !projectQuery.data) {
    return (
      <AppShell>
        <StatusBanner tone="error" title="Project not found">
          {projectQuery.error instanceof Error
            ? projectQuery.error.message
            : 'This project could not be loaded.'}
        </StatusBanner>
      </AppShell>
    );
  }

  const project = projectQuery.data;
  const milestones = milestonesQuery.data ?? [];
  const allTasks = tasksQuery.data ?? [];
  const projectTasks = allTasks.filter(
    (t) => t.project_id === project.id && t.parent_task_id === null,
  );
  const unassociatedTasks = allTasks.filter(
    (t) => t.project_id === null && t.parent_task_id === null,
  );
  const progress = calculateProjectProgress(projectTasks, milestones);

  const editName = draftName ?? project.name;
  const editDesc = draftDesc ?? project.description;
  const editStatus = draftStatus ?? project.status;

  function handleProjectEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = updateProjectSchema.safeParse({
      name: editName,
      description: editDesc,
      status: editStatus,
    });
    if (!parsed.success) {
      setActionError('Please enter a valid project name.');
      return;
    }

    const nextValues = {
      name: editName.trim(),
      description: editDesc.trim(),
      status: editStatus,
    };

    if (editStatus === 'completed' && project.status !== 'completed') {
      setCompletionError(null);
      setPendingCompletionValues(nextValues);
      return;
    }

    updateProjectMutation.mutate({
      revision: project.revision,
      values: nextValues,
    });
  }

  function handleMilestoneSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMilestoneError(undefined);
    const parsed = createMilestoneSchema.safeParse({
      project_id: project.id,
      title: milestoneTitle,
      description: milestoneDesc,
    });
    if (!parsed.success) {
      setMilestoneError(parsed.error.flatten().fieldErrors.title?.[0]);
      return;
    }
    createMilestoneMutation.mutate(parsed.data);
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Link
              to="/app/projects"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to projects
            </Link>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-main)]">
                {project.name}
              </h1>
              <span className="rounded-md bg-[var(--bg-elevated)] px-2.5 py-0.5 text-xs font-medium capitalize text-[var(--text-secondary)]">
                {project.status}
              </span>
            </div>
            {project.description ? (
              <p className="text-sm text-[var(--text-secondary)]">{project.description}</p>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            {project.status === 'active' ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setCompletionError(null);
                  setPendingCompletionValues({
                    name: project.name,
                    description: project.description,
                    status: 'completed',
                  });
                }}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Mark completed</span>
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setIsEditingProject((p) => !p)}>
              {isEditingProject ? 'Close edit' : 'Edit project'}
            </Button>
            {project.status !== 'archived' ? (
              <Button
                variant="secondary"
                onClick={() => archiveMutation.mutate(project.revision)}
                disabled={archiveMutation.isPending}
              >
                <Archive className="h-4 w-4" aria-hidden="true" />
                <span>Archive</span>
              </Button>
            ) : null}
            <Button
              variant="ghost"
              onClick={() => {
                setDeleteError(null);
                setShowDeleteDialog(true);
              }}
              className="text-[var(--status-error-text)] hover:bg-[var(--status-error-bg)]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete project</span>
            </Button>
          </div>
        </div>

        {actionError ? <StatusBanner tone="error">{actionError}</StatusBanner> : null}

        {projectConflict ? (
          <ConflictBanner
            message={projectConflict.message}
            isBusy={updateProjectMutation.isPending}
            onUseServer={() => {
              setDraftName(null);
              setDraftDesc(null);
              setDraftStatus(null);
              setProjectConflict(null);
              invalidateAll();
            }}
            onOverwriteWithMine={() => {
              updateProjectMutation.mutate({
                revision: projectConflict.serverRecord.revision,
                values: projectConflict.pending,
              });
            }}
          />
        ) : null}

        {isEditingProject ? (
          <Card elevated>
            <h2 className="mb-4 text-base font-semibold text-[var(--text-main)]">Edit project</h2>
            <form onSubmit={handleProjectEditSubmit} className="flex flex-col gap-4">
              <Input
                label="Project name"
                value={editName}
                onChange={(e) => setDraftName(e.target.value)}
                required
              />
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-project-desc"
                  className="text-sm font-medium text-[var(--text-main)]"
                >
                  Description
                </label>
                <textarea
                  id="edit-project-desc"
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setDraftDesc(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-[var(--text-main)]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-project-status"
                  className="text-sm font-medium text-[var(--text-main)]"
                >
                  Status
                </label>
                <select
                  id="edit-project-status"
                  value={editStatus}
                  onChange={(e) => setDraftStatus(e.target.value as ProjectStatus)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                >
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={updateProjectMutation.isPending}>
                  Save changes
                </Button>
                <Button variant="ghost" onClick={() => setIsEditingProject(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
        ) : null}

        {/* Progress Summary */}
        <Card>
          <h2 className="text-base font-semibold text-[var(--text-main)]">Progress summary</h2>
          <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Total tasks</dt>
              <dd className="text-xl font-semibold text-[var(--text-main)]">
                {progress.totalTasks}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Completed tasks</dt>
              <dd className="text-xl font-semibold text-[var(--text-main)]">
                {progress.completedTasks}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Remaining tasks</dt>
              <dd className="text-xl font-semibold text-[var(--text-main)]">
                {progress.remainingTasks}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Total milestones</dt>
              <dd className="text-xl font-semibold text-[var(--text-main)]">
                {progress.totalMilestones}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Completed milestones</dt>
              <dd className="text-xl font-semibold text-[var(--text-main)]">
                {progress.completedMilestones}
              </dd>
            </div>
          </dl>
          {progress.totalTasks > 0 ? (
            <div className="mt-4">
              <div
                role="progressbar"
                aria-label="Project task completion"
                aria-valuenow={progress.completedTasks}
                aria-valuemin={0}
                aria-valuemax={progress.totalTasks}
                className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]"
              >
                <div
                  className="levup-progress-fill h-full rounded-full bg-[var(--highlight)]"
                  style={{
                    width: `${Math.round((progress.completedTasks / progress.totalTasks) * 100)}%`,
                  }}
                />
              </div>
            </div>
          ) : null}
        </Card>

        {/* Milestones */}
        <Card className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-[var(--text-main)]">Milestones</h2>

          <form onSubmit={handleMilestoneSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Input
                label="New milestone"
                value={milestoneTitle}
                onChange={(e) => setMilestoneTitle(e.target.value)}
                error={milestoneError}
                placeholder="Milestone title"
              />
            </div>
            <div className="flex-1">
              <Input
                label="Description (optional)"
                value={milestoneDesc}
                onChange={(e) => setMilestoneDesc(e.target.value)}
                placeholder="Optional note"
              />
            </div>
            <Button type="submit" disabled={createMilestoneMutation.isPending}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add milestone</span>
            </Button>
          </form>

          {milestones.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">No milestones added yet.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {milestones.map((m) => {
                const isDone = m.status === 'completed';
                const isEditingThis = editingMilestone?.id === m.id;
                return (
                  <div
                    key={m.id}
                    className="flex flex-col gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
                  >
                    {isEditingThis && editingMilestone ? (
                      <div className="flex flex-col gap-2">
                        <Input
                          label="Milestone title"
                          value={editingMilestone.title}
                          onChange={(e) =>
                            setEditingMilestone({ ...editingMilestone, title: e.target.value })
                          }
                        />
                        <Input
                          label="Description"
                          value={editingMilestone.description}
                          onChange={(e) =>
                            setEditingMilestone({
                              ...editingMilestone,
                              description: e.target.value,
                            })
                          }
                        />
                        <div className="flex gap-2">
                          <Button
                            onClick={() =>
                              updateMilestoneMutation.mutate({
                                id: m.id,
                                revision: m.revision,
                                patch: {
                                  title: editingMilestone.title,
                                  description: editingMilestone.description,
                                },
                              })
                            }
                          >
                            Save
                          </Button>
                          <Button variant="ghost" onClick={() => setEditingMilestone(null)}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateMilestoneMutation.mutate({
                                id: m.id,
                                revision: m.revision,
                                patch: { status: isDone ? 'not_started' : 'completed' },
                              })
                            }
                            aria-label={isDone ? `Reopen ${m.title}` : `Complete ${m.title}`}
                            className="mt-0.5 text-[var(--accent-primary)]"
                          >
                            {isDone ? (
                              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                            ) : (
                              <Circle className="h-5 w-5" aria-hidden="true" />
                            )}
                          </button>
                          <div>
                            <p
                              className={`text-sm font-medium ${
                                isDone
                                  ? 'text-[var(--text-secondary)] line-through'
                                  : 'text-[var(--text-main)]'
                              }`}
                            >
                              {m.title}
                            </p>
                            {m.description ? (
                              <p className="text-xs text-[var(--text-secondary)]">
                                {m.description}
                              </p>
                            ) : null}
                            {m.completed_at ? (
                              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                                Completed {new Date(m.completed_at).toLocaleString()}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            onClick={() => setEditingMilestone(m)}
                            className="px-2 py-1 text-xs"
                          >
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => deleteMilestoneMutation.mutate(m.id)}
                            aria-label={`Delete milestone ${m.title}`}
                            className="px-2 py-1 text-xs text-[var(--status-error-text)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Associated Tasks */}
        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--text-main)]">Project tasks</h2>
            <Button variant="secondary" onClick={() => setShowNewTaskForm((p) => !p)}>
              {showNewTaskForm ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{showNewTaskForm ? 'Close' : 'Add task to project'}</span>
            </Button>
          </div>

          {showNewTaskForm ? (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
              <TaskForm
                projects={allProjectsQuery.data ?? [project]}
                milestones={milestones}
                defaultProjectId={project.id}
                isSubmitting={createProjectTaskMutation.isPending}
                onSubmit={(values) => {
                  createProjectTaskMutation.mutate({
                    ...values,
                    project_id: project.id,
                  });
                }}
                onCancel={() => setShowNewTaskForm(false)}
              />
            </div>
          ) : null}

          {unassociatedTasks.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Associate existing task"
                value={selectedExistingTaskId}
                onChange={(e) => setSelectedExistingTaskId(e.target.value)}
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
              >
                <option value="">Link an existing ungrouped task…</option>
                {unassociatedTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
              <Button
                variant="secondary"
                disabled={!selectedExistingTaskId || associateTaskMutation.isPending}
                onClick={() => {
                  const target = unassociatedTasks.find((t) => t.id === selectedExistingTaskId);
                  if (!target) return;
                  associateTaskMutation.mutate({
                    taskId: target.id,
                    revision: target.revision,
                    projectId: project.id,
                    milestoneId: null,
                  });
                }}
              >
                Link task
              </Button>
            </div>
          ) : null}

          {projectTasks.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No tasks associated with this project yet.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {projectTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                >
                  <div>
                    <p
                      className={`text-sm font-medium ${
                        t.status === 'completed'
                          ? 'text-[var(--text-secondary)] line-through'
                          : 'text-[var(--text-main)]'
                      }`}
                    >
                      {t.title}
                    </p>
                    <p className="text-xs capitalize text-[var(--text-secondary)]">
                      {t.priority} priority · {t.status.replace('_', ' ')}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      associateTaskMutation.mutate({
                        taskId: t.id,
                        revision: t.revision,
                        projectId: null,
                        milestoneId: null,
                      })
                    }
                    className="text-xs"
                  >
                    Disassociate
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(pendingCompletionValues)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingCompletionValues(null);
            setCompletionError(null);
          }
        }}
        title="Mark project as completed?"
        description="Are you sure you've completed this project? You can still review its details afterwards."
        confirmLabel="Complete Project"
        cancelLabel="Cancel"
        isPending={updateProjectMutation.isPending}
        error={completionError}
        onConfirm={() => {
          if (!pendingCompletionValues) return;
          updateProjectMutation.mutate({
            revision: project.revision,
            values: pendingCompletionValues,
          });
        }}
      />

      <ConfirmDialog
        open={showDeleteDialog}
        onOpenChange={(open) => {
          if (!open) {
            setShowDeleteDialog(false);
            setDeleteError(null);
          }
        }}
        title="Delete project?"
        description={`Deleting "${project.name}" permanently removes this project and its milestones. Associated tasks will be kept and unlinked from the project.`}
        confirmLabel="Delete Project"
        cancelLabel="Cancel"
        tone="destructive"
        isPending={deleteProjectMutation.isPending}
        error={deleteError}
        onConfirm={() => {
          deleteProjectMutation.mutate();
        }}
      />
    </AppShell>
  );
}
