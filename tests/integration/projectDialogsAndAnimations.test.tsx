import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session, User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { AuthContext, type AuthContextValue } from '@/features/auth/authContext';
import { ProjectDetailPage } from '@/features/projects/ProjectDetailPage';
import * as projectService from '@/features/projects/projectService';
import * as taskService from '@/features/tasks/taskService';
import type { ProjectRow, TaskRow } from '@/infrastructure/supabase/types';
import { REDUCED_MOTION_STORAGE_KEY } from '@/shared/types/theme';

const mockUser = { id: 'user-1', email: 'alex@example.com' } as User;
const mockSession = { user: mockUser } as Session;

const sampleProject: ProjectRow = {
  id: '11111111-1111-4111-8111-111111111111',
  user_id: 'user-1',
  name: 'Focus Space',
  description: 'Calm workspace',
  status: 'active',
  revision: 1,
  created_at: '2026-12-09T00:00:00Z',
  updated_at: '2026-12-09T00:00:00Z',
};

const sampleTask: TaskRow = {
  id: '22222222-2222-4222-8222-222222222222',
  user_id: 'user-1',
  project_id: sampleProject.id,
  milestone_id: null,
  parent_task_id: null,
  title: 'Organise desk',
  description: '',
  priority: 'medium',
  size: 'small',
  due_at: null,
  status: 'completed',
  completed_at: '2026-12-09T01:00:00Z',
  revision: 1,
  created_at: '2026-12-09T00:00:00Z',
  updated_at: '2026-12-09T01:00:00Z',
};

function renderProjectDetail() {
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
          <MemoryRouter initialEntries={[`/app/projects/${sampleProject.id}`]}>
            <Routes>
              <Route path="/app/projects/:projectId" element={<ProjectDetailPage />} />
              <Route path="/app/projects" element={<h1>Projects List Destination</h1>} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('Project Deletion, Completion Confirmation, Animations & Reduced Motion', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(projectService, 'getProjectById').mockResolvedValue(sampleProject);
    vi.spyOn(projectService, 'listProjects').mockResolvedValue([sampleProject]);
    vi.spyOn(projectService, 'listMilestones').mockResolvedValue([]);
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([sampleTask]);
  });

  it('requires confirmation to delete a project, supports cancel and Escape, and preserves tasks', async () => {
    const user = userEvent.setup();
    const deleteSpy = vi.spyOn(projectService, 'deleteProject').mockResolvedValue(undefined);

    renderProjectDetail();

    const deleteTrigger = await screen.findByRole('button', { name: /delete project/i });
    await user.click(deleteTrigger);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByText(/associated tasks will be kept and unlinked from the project/i),
    ).toBeInTheDocument();

    // Cancel via button
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(deleteSpy).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Open again and dismiss via Escape (keyboard accessibility + focus return)
    await user.click(deleteTrigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(deleteTrigger).toHaveFocus();

    // Confirm deletion
    await user.click(deleteTrigger);
    await user.click(screen.getByRole('button', { name: /^delete project$/i }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('user-1', sampleProject.id);
    });
    expect(await screen.findByRole('heading', { name: /projects list destination/i })).toBeInTheDocument();
  });

  it('displays error in dialog if project deletion fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(projectService, 'deleteProject').mockRejectedValue(
      new Error('Network error while deleting'),
    );

    renderProjectDetail();

    await user.click(await screen.findByRole('button', { name: /delete project/i }));
    await user.click(screen.getByRole('button', { name: /^delete project$/i }));

    expect(await screen.findByText(/network error while deleting/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('requires confirmation before marking a project completed and supports cancel', async () => {
    const user = userEvent.setup();
    const updateSpy = vi.spyOn(projectService, 'updateProject').mockResolvedValue({
      ...sampleProject,
      status: 'completed',
      revision: 2,
    });

    renderProjectDetail();

    const completeTrigger = await screen.findByRole('button', { name: /mark completed/i });
    await user.click(completeTrigger);

    expect(screen.getByRole('heading', { name: /mark project as completed\?/i })).toBeInTheDocument();
    expect(
      screen.getByText(/are you sure you've completed this project\?/i),
    ).toBeInTheDocument();

    // Cancel leaves project unchanged
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(updateSpy).not.toHaveBeenCalled();

    // Confirm executes mutation
    await user.click(completeTrigger);
    await user.click(screen.getByRole('button', { name: /^complete project$/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('user-1', sampleProject.id, 1, {
        name: sampleProject.name,
        description: sampleProject.description,
        status: 'completed',
      });
    });
  });

  it('renders smooth progress bar and respects reduced-motion attribute', async () => {
    window.localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, 'true');
    renderProjectDetail();

    const progressbar = await screen.findByRole('progressbar', {
      name: /project task completion/i,
    });
    expect(progressbar).toHaveAttribute('aria-valuenow', '1');
    expect(progressbar).toHaveAttribute('aria-valuemax', '1');
    expect(progressbar.firstElementChild).toHaveClass('levup-progress-fill');
    expect(document.documentElement.getAttribute('data-reduced-motion')).toBe('true');
  });
});
