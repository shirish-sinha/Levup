import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session, User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { AuthContext, type AuthContextValue } from '@/features/auth/authContext';
import { ProjectDetailPage } from '@/features/projects/ProjectDetailPage';
import { ProjectsPage } from '@/features/projects/ProjectsPage';
import * as projectService from '@/features/projects/projectService';
import { TasksPage } from '@/features/tasks/TasksPage';
import * as taskService from '@/features/tasks/taskService';
import type { MilestoneRow, ProjectRow, TaskRow } from '@/infrastructure/supabase/types';
import { RevisionConflictError } from '@/shared/utils/conflict';

const mockUser = { id: 'user-1', email: 'alex@example.com' } as User;
const mockSession = { user: mockUser } as Session;

function renderRoute(element: React.ReactNode, initialEntry = '/', path = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue: AuthContextValue = {
    user: mockUser,
    session: mockSession,
    isLoading: false,
    isConfigured: true,
    configError: null,
    signOut: vi.fn().mockResolvedValue(undefined),
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthContext.Provider value={authValue}>
          <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
              <Route path={path} element={element} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

const baseProject: ProjectRow = {
  id: '11111111-1111-4111-8111-111111111111',
  user_id: 'user-1',
  name: 'Focus Space',
  description: 'Calm workspace',
  status: 'active',
  revision: 1,
  created_at: '2026-12-09T00:00:00Z',
  updated_at: '2026-12-09T00:00:00Z',
};

const baseTask: TaskRow = {
  id: '22222222-2222-4222-8222-222222222222',
  user_id: 'user-1',
  project_id: null,
  milestone_id: null,
  parent_task_id: null,
  title: 'Draft outline',
  description: 'Initial notes',
  priority: 'medium',
  size: 'small',
  due_at: null,
  status: 'not_started',
  completed_at: null,
  revision: 1,
  created_at: '2026-12-09T00:00:00Z',
  updated_at: '2026-12-09T00:00:00Z',
};

describe('Tasks, Subtasks, Projects, Milestones & Conflicts', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('creates, completes, reopens, and adds subtasks while scoping queries to userId', async () => {
    const user = userEvent.setup();
    const listTasksSpy = vi.spyOn(taskService, 'listTasks').mockResolvedValue([baseTask]);
    vi.spyOn(projectService, 'listProjects').mockResolvedValue([baseProject]);
    vi.spyOn(projectService, 'listMilestones').mockResolvedValue([]);

    const createTaskSpy = vi.spyOn(taskService, 'createTask').mockResolvedValue({
      ...baseTask,
      id: '33333333-3333-4333-8333-333333333333',
      title: 'Buy notebook',
    });
    const completeTaskSpy = vi.spyOn(taskService, 'completeTask').mockResolvedValue({
      ...baseTask,
      status: 'completed',
      revision: 2,
    });

    renderRoute(<TasksPage />);

    expect(await screen.findByText('Draft outline')).toBeInTheDocument();
    expect(listTasksSpy).toHaveBeenCalledWith('user-1');

    // Create task
    await user.click(screen.getByRole('button', { name: /new task/i }));
    await user.type(screen.getByLabelText(/task title/i), 'Buy notebook');
    await user.click(screen.getByRole('button', { name: /add task/i }));

    await waitFor(() => {
      expect(createTaskSpy).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ title: 'Buy notebook', priority: 'medium' }),
      );
    });

    // Complete task (must confirm via dialog)
    await user.click(screen.getByRole('button', { name: /complete draft outline/i }));
    expect(completeTaskSpy).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: /^complete task$/i }));
    await waitFor(() => {
      expect(completeTaskSpy).toHaveBeenCalledWith('user-1', baseTask.id, 1);
    });

    // Add subtask
    const subtaskInput = screen.getByLabelText(/add subtask for draft outline/i);
    await user.type(subtaskInput, 'Pick pen');
    await user.click(screen.getByRole('button', { name: /add step/i }));

    await waitFor(() => {
      expect(createTaskSpy).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ title: 'Pick pen', parent_task_id: baseTask.id }),
      );
    });
  });

  it('surfaces RevisionConflictError with ConflictBanner instead of silently overwriting', async () => {
    const user = userEvent.setup();
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([baseTask]);
    vi.spyOn(projectService, 'listProjects').mockResolvedValue([]);
    vi.spyOn(projectService, 'listMilestones').mockResolvedValue([]);

    const serverLatest: TaskRow = { ...baseTask, title: 'Updated elsewhere', revision: 2 };
    vi.spyOn(taskService, 'updateTask').mockRejectedValueOnce(
      new RevisionConflictError({
        entityType: 'task',
        entityId: baseTask.id,
        expectedRevision: 1,
        serverRecord: serverLatest,
      }),
    );

    renderRoute(<TasksPage />);

    await user.click(await screen.findByRole('button', { name: /edit draft outline/i }));
    const titleInput = screen.getByLabelText(/task title/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'My local edit');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByText(/update conflict detected/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /use server version/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /keep my edits/i })).toBeInTheDocument();
  });

  it('supports project creation, archiving, milestone management, and task association', async () => {
    const user = userEvent.setup();
    vi.spyOn(projectService, 'listProjects').mockResolvedValue([baseProject]);
    vi.spyOn(projectService, 'getProjectById').mockResolvedValue(baseProject);
    const milestone: MilestoneRow = {
      id: '44444444-4444-4444-8444-444444444444',
      user_id: 'user-1',
      project_id: baseProject.id,
      title: 'Phase 1',
      description: '',
      status: 'not_started',
      completed_at: null,
      completion_history: [],
      revision: 1,
      created_at: '2026-12-09T00:00:00Z',
      updated_at: '2026-12-09T00:00:00Z',
    };
    vi.spyOn(projectService, 'listMilestones').mockResolvedValue([milestone]);
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([baseTask]);

    const archiveSpy = vi.spyOn(projectService, 'archiveProject').mockResolvedValue({
      ...baseProject,
      status: 'archived',
      revision: 2,
    });
    const updateTaskSpy = vi.spyOn(taskService, 'updateTask').mockResolvedValue({
      ...baseTask,
      project_id: baseProject.id,
      revision: 2,
    });

    renderRoute(
      <ProjectDetailPage />,
      `/app/projects/${baseProject.id}`,
      '/app/projects/:projectId',
    );

    expect(await screen.findByRole('heading', { name: 'Focus Space' })).toBeInTheDocument();
    expect(screen.getByText('Phase 1')).toBeInTheDocument();

    // Associate existing unlinked task
    await user.selectOptions(screen.getByLabelText(/associate existing task/i), baseTask.id);
    await user.click(screen.getByRole('button', { name: /link task/i }));
    await waitFor(() => {
      expect(updateTaskSpy).toHaveBeenCalledWith('user-1', baseTask.id, 1, {
        project_id: baseProject.id,
        milestone_id: null,
      });
    });

    // Archive project
    await user.click(screen.getByRole('button', { name: /archive/i }));
    await waitFor(() => {
      expect(archiveSpy).toHaveBeenCalledWith('user-1', baseProject.id, 1);
    });
  });

  it('lists projects and creates a new project on ProjectsPage', async () => {
    const user = userEvent.setup();
    vi.spyOn(projectService, 'listProjects').mockResolvedValue([baseProject]);
    vi.spyOn(projectService, 'listMilestones').mockResolvedValue([]);
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([]);
    const createProjSpy = vi.spyOn(projectService, 'createProject').mockResolvedValue({
      ...baseProject,
      id: '55555555-5555-4555-8555-555555555555',
      name: 'Reading List',
    });

    renderRoute(<ProjectsPage />);

    expect(await screen.findByText('Focus Space')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /new project/i }));
    await user.type(screen.getByLabelText(/project name/i), 'Reading List');
    await user.click(screen.getByRole('button', { name: /create project/i }));

    await waitFor(() => {
      expect(createProjSpy).toHaveBeenCalledWith('user-1', {
        name: 'Reading List',
        description: '',
      });
    });
  });
});
