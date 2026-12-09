import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session, User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { AuthContext, type AuthContextValue } from '@/features/auth/authContext';
import * as authService from '@/features/auth/authService';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import * as projectService from '@/features/projects/projectService';
import { TasksPage } from '@/features/tasks/TasksPage';
import * as taskService from '@/features/tasks/taskService';
import type { TaskRow } from '@/infrastructure/supabase/types';
import { REDUCED_MOTION_STORAGE_KEY } from '@/shared/types/theme';

const mockUser = { id: 'user-1', email: 'alex@example.com' } as User;
const mockSession = { user: mockUser } as Session;

function renderPage(ui: React.ReactNode, initialEntry: string, path: string) {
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
              <Route path={path} element={ui} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

const todayIso = new Date().toISOString();

const activeTask: TaskRow = {
  id: '22222222-2222-4222-8222-222222222222',
  user_id: 'user-1',
  project_id: null,
  milestone_id: null,
  parent_task_id: null,
  title: 'Prepare notes',
  description: '',
  priority: 'medium',
  size: 'small',
  due_at: todayIso,
  status: 'not_started',
  completed_at: null,
  revision: 1,
  created_at: todayIso,
  updated_at: todayIso,
};

const subtask: TaskRow = {
  ...activeTask,
  id: '33333333-3333-4333-8333-333333333333',
  parent_task_id: activeTask.id,
  title: 'Review checklist',
  due_at: null,
};

const completedTask: TaskRow = {
  ...activeTask,
  id: '44444444-4444-4444-8444-444444444444',
  title: 'Done item',
  status: 'completed',
  completed_at: todayIso,
};

describe('Mandatory Task Completion Confirmation & Animation Classes', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authService, 'fetchOwnProfile').mockResolvedValue({
      id: 'user-1',
      display_name: 'Alex',
      timezone: 'UTC',
      created_at: todayIso,
      updated_at: todayIso,
    });
    vi.spyOn(projectService, 'listProjects').mockResolvedValue([]);
    vi.spyOn(projectService, 'listMilestones').mockResolvedValue([]);
  });

  it('requires confirmation on TasksPage checkbox, supports Cancel, and prevents premature completion', async () => {
    const user = userEvent.setup();
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([activeTask, subtask]);
    const completeSpy = vi.spyOn(taskService, 'completeTask').mockResolvedValue({
      ...activeTask,
      status: 'completed',
      revision: 2,
    });

    renderPage(<TasksPage />, '/app/tasks', '/app/tasks');

    await user.click(await screen.findByRole('button', { name: /^complete prepare notes$/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog).not.toHaveClass('-translate-x-1/2');
    expect(dialog).not.toHaveClass('-translate-y-1/2');
    expect(dialog.parentElement).toHaveClass('fixed', 'inset-0', 'flex', 'items-center', 'justify-center');
    expect(completeSpy).not.toHaveBeenCalled();

    // Cancel closes dialog without mutating
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(completeSpy).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Confirm completes task
    await user.click(screen.getByRole('button', { name: /^complete prepare notes$/i }));
    await user.click(screen.getByRole('button', { name: /^complete task$/i }));
    await waitFor(() => {
      expect(completeSpy).toHaveBeenCalledWith('user-1', activeTask.id, 1);
    });
  });

  it('requires confirmation when completing a subtask on TasksPage', async () => {
    const user = userEvent.setup();
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([activeTask, subtask]);
    const completeSpy = vi.spyOn(taskService, 'completeTask').mockResolvedValue({
      ...subtask,
      status: 'completed',
      revision: 2,
    });

    renderPage(<TasksPage />, '/app/tasks', '/app/tasks');

    await user.click(await screen.findByRole('button', { name: /complete subtask review checklist/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(completeSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /^complete task$/i }));
    await waitFor(() => {
      expect(completeSpy).toHaveBeenCalledWith('user-1', subtask.id, 1);
    });
  });

  it('requires confirmation when changing task status to completed in Edit form', async () => {
    const user = userEvent.setup();
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([activeTask]);
    const updateSpy = vi.spyOn(taskService, 'updateTask').mockResolvedValue({
      ...activeTask,
      status: 'completed',
      revision: 2,
    });

    renderPage(<TasksPage />, '/app/tasks', '/app/tasks');

    await user.click(await screen.findByRole('button', { name: /edit prepare notes/i }));
    await user.selectOptions(screen.getByLabelText(/status/i), 'completed');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /^complete task$/i }));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        'user-1',
        activeTask.id,
        1,
        expect.objectContaining({ status: 'completed' }),
      );
    });
  });

  it('requires confirmation on DashboardPage Today tasks and handles errors + pending state', async () => {
    const user = userEvent.setup();
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([activeTask]);

    const rejectRef: { fn?: (err: Error) => void } = {};
    const completeSpy = vi
      .spyOn(taskService, 'completeTask')
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectRef.fn = reject;
          }),
      );

    renderPage(<DashboardPage />, '/app', '/app');

    await user.click(await screen.findByRole('button', { name: /complete prepare notes/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(completeSpy).not.toHaveBeenCalled();

    const confirmBtn = screen.getByRole('button', { name: /^complete task$/i });
    await user.click(confirmBtn);

    // Pending state disables button and prevents duplicate submissions
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /working…/i })).toBeDisabled();
    });
    expect(completeSpy).toHaveBeenCalledTimes(1);

    // Error keeps dialog open and displays message
    rejectRef.fn?.(new Error('Database unavailable'));
    expect(await screen.findByText(/database unavailable/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('does not show confirmation when reopening a completed task', async () => {
    const user = userEvent.setup();
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([completedTask]);
    const reopenSpy = vi.spyOn(taskService, 'reopenTask').mockResolvedValue({
      ...completedTask,
      status: 'not_started',
      revision: 2,
    });

    renderPage(<TasksPage />, '/app/tasks', '/app/tasks');

    await user.click(screen.getByRole('tab', { name: /completed/i }));
    const reopenButtons = await screen.findAllByRole('button', { name: /reopen done item/i });
    await user.click(reopenButtons[0]!);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(reopenSpy).toHaveBeenCalledWith('user-1', completedTask.id, 1);
    });
  });

  it('applies animation classes and reduced-motion attribute', async () => {
    window.localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, 'true');
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([activeTask]);

    renderPage(<TasksPage />, '/app/tasks', '/app/tasks');

    expect(await screen.findByText('Prepare notes')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveClass('levup-page-enter');
    expect(document.documentElement.getAttribute('data-reduced-motion')).toBe('true');
  });
});
