import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session, User } from '@supabase/supabase-js';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { AppRouter } from '@/app/router/AppRouter';
import { AuthContext, type AuthContextValue } from '@/features/auth/authContext';
import * as authService from '@/features/auth/authService';
import * as projectService from '@/features/projects/projectService';
import * as taskService from '@/features/tasks/taskService';

function renderWithProviders(initialRoute: string, authOverrides: Partial<AuthContextValue> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue: AuthContextValue = {
    user: null,
    session: null,
    isLoading: false,
    isConfigured: true,
    configError: null,
    signOut: vi.fn().mockResolvedValue(undefined),
    ...authOverrides,
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthContext.Provider value={authValue}>
          <MemoryRouter initialEntries={[initialRoute]}>
            <AppRouter />
          </MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('Authentication UI and Protected Routes', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated users from /app to /login', async () => {
    renderWithProviders('/app');

    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
  });

  it('shows inline validation errors on invalid login submission', async () => {
    const user = userEvent.setup();
    renderWithProviders('/login');

    const signInButton = await screen.findByRole('button', { name: /^sign in$/i });
    await user.click(signInButton);

    expect(await screen.findByText(/please enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/password must be at least 8 characters/i)).toBeInTheDocument();
  });

  it('shows setup banner when Supabase environment variables are missing', async () => {
    renderWithProviders('/login', {
      isConfigured: false,
      configError: 'Supabase environment variables are not configured.',
    });

    expect(await screen.findByText(/supabase setup needed/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeDisabled();
  });

  it('requires an active recovery session on /reset-password', async () => {
    renderWithProviders('/reset-password');

    expect(await screen.findByText(/recovery link required/i)).toBeInTheDocument();
  });

  it('renders protected home route and fetches only the authenticated user profile', async () => {
    const mockUser = { id: 'user-123', email: 'alex@example.com' } as User;
    const mockSession = { user: mockUser } as Session;
    const fetchProfileSpy = vi.spyOn(authService, 'fetchOwnProfile').mockResolvedValue({
      id: 'user-123',
      display_name: 'Alex',
      timezone: 'UTC',
      created_at: '2026-12-08T00:00:00Z',
      updated_at: '2026-12-08T00:00:00Z',
    });
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([]);
    vi.spyOn(projectService, 'listProjects').mockResolvedValue([]);
    vi.spyOn(projectService, 'listMilestones').mockResolvedValue([]);

    renderWithProviders('/app', {
      user: mockUser,
      session: mockSession,
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /welcome, alex/i })).toBeInTheDocument();
    });

    expect(fetchProfileSpy).toHaveBeenCalledTimes(1);
    expect(fetchProfileSpy).toHaveBeenCalledWith('user-123');
  });
});
