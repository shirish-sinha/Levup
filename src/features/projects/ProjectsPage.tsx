import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderKanban, Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/app/layouts/AppShell';
import { useAuth } from '@/features/auth/useAuth';
import { listTasks } from '@/features/tasks/taskService';
import type { ProjectStatus } from '@/infrastructure/supabase/types';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { Input } from '@/shared/components/Input';
import { LoadingState } from '@/shared/components/LoadingState';
import { StatusBanner } from '@/shared/components/StatusBanner';
import { calculateProjectProgress } from './progress';
import { createProject, listMilestones, listProjects } from './projectService';
import { createProjectSchema } from './validation';

type ProjectFilter = ProjectStatus | 'all';

export function ProjectsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<ProjectFilter>('active');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();
  const [actionError, setActionError] = useState<string | null>(null);

  const projectsQuery = useQuery({
    queryKey: ['projects', user?.id],
    queryFn: () => listProjects(user!.id),
    enabled: Boolean(user?.id),
  });

  const tasksQuery = useQuery({
    queryKey: ['tasks', user?.id],
    queryFn: () => listTasks(user!.id),
    enabled: Boolean(user?.id),
  });

  const milestonesQuery = useQuery({
    queryKey: ['milestones', user?.id],
    queryFn: () => listMilestones(user!.id),
    enabled: Boolean(user?.id),
  });

  const createMutation = useMutation({
    mutationFn: (input: { name: string; description: string }) => createProject(user!.id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', user?.id] });
      setName('');
      setDescription('');
      setShowCreateForm(false);
      setActionError(null);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Unable to create project.');
    },
  });

  function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNameError(undefined);
    setActionError(null);

    const parsed = createProjectSchema.safeParse({ name, description });
    if (!parsed.success) {
      setNameError(parsed.error.flatten().fieldErrors.name?.[0]);
      return;
    }

    createMutation.mutate(parsed.data);
  }

  const projects = (projectsQuery.data ?? []).filter((p) =>
    filter === 'all' ? true : p.status === filter,
  );
  const allTasks = tasksQuery.data ?? [];
  const allMilestones = milestonesQuery.data ?? [];

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-main)]">
              Projects
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Group related tasks and milestones into steady, manageable steps.
            </p>
          </div>
          <Button onClick={() => setShowCreateForm((prev) => !prev)}>
            {showCreateForm ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{showCreateForm ? 'Close' : 'New project'}</span>
          </Button>
        </div>

        {actionError ? <StatusBanner tone="error">{actionError}</StatusBanner> : null}

        {showCreateForm ? (
          <Card className="levup-panel-enter">
            <h2 className="mb-4 text-base font-semibold text-[var(--text-main)]">Create project</h2>
            <form onSubmit={handleCreateSubmit} noValidate className="flex flex-col gap-4">
              <Input
                label="Project name"
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={nameError}
                placeholder="Home studio refresh"
                required
              />
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="project-description"
                  className="text-sm font-medium text-[var(--text-main)]"
                >
                  Description (optional)
                </label>
                <textarea
                  id="project-description"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is this project about?"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-[var(--text-main)] placeholder:text-[var(--text-secondary)]"
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Creating…' : 'Create project'}
                </Button>
                <Button variant="ghost" onClick={() => setShowCreateForm(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
        ) : null}

        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter projects">
          {(['active', 'completed', 'archived', 'all'] as const).map((tab) => (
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

        {projectsQuery.isLoading ? <LoadingState message="Loading projects…" /> : null}

        {projectsQuery.isError ? (
          <StatusBanner tone="error" title="Could not load projects">
            {projectsQuery.error instanceof Error
              ? projectsQuery.error.message
              : 'Unable to fetch projects.'}
          </StatusBanner>
        ) : null}

        {!projectsQuery.isLoading && !projectsQuery.isError && projects.length === 0 ? (
          <Card className="levup-panel-enter">
            <p className="text-sm text-[var(--text-secondary)]">
              No {filter === 'all' ? '' : `${filter} `}projects yet.
            </p>
          </Card>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          {projects.map((project) => {
            const progress = calculateProjectProgress(
              allTasks.filter((t) => t.project_id === project.id),
              allMilestones.filter((m) => m.project_id === project.id),
            );

            return (
              <Card key={project.id} interactive className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FolderKanban
                        className="h-4 w-4 text-[var(--accent-primary)]"
                        aria-hidden="true"
                      />
                      <h2 className="text-base font-semibold text-[var(--text-main)]">
                        {project.name}
                      </h2>
                    </div>
                    <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-xs font-medium capitalize text-[var(--text-secondary)]">
                      {project.status}
                    </span>
                  </div>
                  {project.description ? (
                    <p className="mt-2 text-sm text-[var(--text-secondary)]">
                      {project.description}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]">
                    <span>
                      Tasks: {progress.completedTasks}/{progress.totalTasks} done (
                      {progress.remainingTasks} remaining)
                    </span>
                    <span>
                      Milestones: {progress.completedMilestones}/{progress.totalMilestones}
                    </span>
                  </div>
                  <div>
                    <Button asChild variant="secondary" className="w-full sm:w-auto">
                      <Link to={`/app/projects/${project.id}`}>View project</Link>
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
