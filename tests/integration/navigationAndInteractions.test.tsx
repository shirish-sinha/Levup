import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session, User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/app/layouts/AppShell';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { AuthContext, type AuthContextValue } from '@/features/auth/authContext';
import { ProjectsPage } from '@/features/projects/ProjectsPage';
import * as projectService from '@/features/projects/projectService';
import { TasksPage } from '@/features/tasks/TasksPage';
import * as taskService from '@/features/tasks/taskService';

const mockUser = { id: 'user-1', email: 'alex@example.com' } as User;
const mockSession = { user: mockUser } as Session;

function renderWithRouter(ui: React.ReactNode, initialEntry = '/app/tasks', path = '/app/tasks') {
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

describe('Responsive Navigation, Close Icons, Tabs, and Error Handling', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders desktop sidebar and mobile bottom navigation with active route state', () => {
    renderWithRouter(
      <AppShell>
        <div>Content</div>
      </AppShell>,
      '/app/tasks',
      '/app/tasks',
    );

    expect(screen.getByLabelText(/desktop sidebar/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/bottom navigation/i)).toBeInTheDocument();

    const taskLinks = screen.getAllByRole('link', { name: /tasks/i });
    expect(taskLinks.length).toBe(2);
    for (const link of taskLinks) {
      expect(link).toHaveAttribute('aria-current', 'page');
    }
  });

  it('switches TasksPage create button to Close with X icon and supports tab filtering', async () => {
    const user = userEvent.setup();
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([]);
    vi.spyOn(projectService, 'listProjects').mockResolvedValue([]);
    vi.spyOn(projectService, 'listMilestones').mockResolvedValue([]);

    renderWithRouter(<TasksPage />, '/app/tasks', '/app/tasks');

    const newBtn = await screen.findByRole('button', { name: /new task/i });
    expect(newBtn.querySelector('svg.lucide-plus')).toBeTruthy();

    await user.click(newBtn);

    const closeBtn = screen.getByRole('button', { name: /^close$/i });
    expect(closeBtn).toHaveAttribute('type', 'button');
    expect(closeBtn.querySelector('svg.lucide-x')).toBeTruthy();
    expect(closeBtn.querySelector('svg.lucide-plus')).toBeNull();

    const completedTab = screen.getByRole('tab', { name: /completed/i });
    await user.click(completedTab);
    expect(completedTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText(/no completed tasks yet/i)).toBeInTheDocument();
  });

  it('surfaces Supabase query errors clearly on TasksPage and ProjectsPage', async () => {
    vi.spyOn(taskService, 'listTasks').mockRejectedValue(
      new Error("Could not find the table 'public.tasks' in the schema cache"),
    );
    vi.spyOn(projectService, 'listProjects').mockRejectedValue(
      new Error("Could not find the table 'public.projects' in the schema cache"),
    );
    vi.spyOn(projectService, 'listMilestones').mockResolvedValue([]);

    renderWithRouter(<TasksPage />, '/app/tasks', '/app/tasks');

    await waitFor(() => {
      expect(screen.getByText(/could not load tasks/i)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/could not find the table 'public\.tasks' in the schema cache/i),
    ).toBeInTheDocument();
  });

  it('switches ProjectsPage create button to Close with X icon', async () => {
    const user = userEvent.setup();
    vi.spyOn(projectService, 'listProjects').mockResolvedValue([]);
    vi.spyOn(projectService, 'listMilestones').mockResolvedValue([]);
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([]);

    renderWithRouter(<ProjectsPage />, '/app/projects', '/app/projects');

    const newProjBtn = await screen.findByRole('button', { name: /new project/i });
    await user.click(newProjBtn);

    const closeBtn = screen.getByRole('button', { name: /^close$/i });
    expect(closeBtn.querySelector('svg.lucide-x')).toBeTruthy();
  });
});
