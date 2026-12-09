import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session, User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { AuthContext, type AuthContextValue } from '@/features/auth/authContext';
import * as authService from '@/features/auth/authService';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import * as projectService from '@/features/projects/projectService';
import { xpRequiredForLevel } from '@/features/progression/progressionEngine';
import * as progressionService from '@/features/progression/progressionService';
import { useXpFeedbackStore } from '@/features/progression/useXpFeedbackStore';
import * as taskService from '@/features/tasks/taskService';
import { REDUCED_MOTION_STORAGE_KEY } from '@/shared/types/theme';

const mockUser = { id: 'user-1', email: 'alex@example.com' } as User;
const mockSession = { user: mockUser } as Session;

function renderDashboard() {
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
          <MemoryRouter initialEntries={['/app']}>
            <Routes>
              <Route path="/app" element={<DashboardPage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('Dashboard Level Card, Cap Notice, Level-Up Celebration & XP History', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useXpFeedbackStore.getState().reset();
    vi.spyOn(authService, 'fetchOwnProfile').mockResolvedValue({
      id: 'user-1',
      display_name: 'Alex',
      timezone: 'UTC',
      created_at: '2026-12-09T00:00:00Z',
      updated_at: '2026-12-09T00:00:00Z',
    });
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([]);
    vi.spyOn(projectService, 'listProjects').mockResolvedValue([]);
    vi.spyOn(projectService, 'listMilestones').mockResolvedValue([]);
  });

  it('renders Level 100 complete state, daily cap notice (dismissible), and XP history', async () => {
    const user = userEvent.setup();
    vi.spyOn(progressionService, 'fetchLifetimeXp').mockResolvedValue(xpRequiredForLevel(100));
    vi.spyOn(progressionService, 'fetchDailyXpTotal').mockResolvedValue({
      user_id: 'user-1',
      local_date: '2026-12-09',
      earned_xp: 150,
      small_task_awards: 2,
      workout_awarded: true,
      updated_at: '2026-12-09T12:00:00Z',
    });
    vi.spyOn(progressionService, 'listRecentXpEvents').mockResolvedValue([
      {
        id: 'ev-1',
        user_id: 'user-1',
        source_type: 'milestone',
        source_id: 'm-1',
        raw_xp: 50,
        xp_amount: 50,
        local_date: '2026-12-09',
        created_at: '2026-12-09T12:00:00Z',
      },
    ]);

    renderDashboard();

    expect(await screen.findByText(/level 100 reached/i)).toBeInTheDocument();
    expect(screen.getByText(/150 \/ 150 xp today/i)).toBeInTheDocument();
    expect(screen.getByText(/today's 150 xp daily cap is reached/i)).toBeInTheDocument();
    expect(screen.getByText('Project milestone')).toBeInTheDocument();
    expect(screen.getByText('+50 XP')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /dismiss daily cap notice/i }));
    await waitFor(() => {
      expect(screen.queryByText(/today's 150 xp daily cap is reached/i)).not.toBeInTheDocument();
    });
  });

  it('shows empty and error states for XP history', async () => {
    vi.spyOn(progressionService, 'fetchLifetimeXp').mockResolvedValue(0);
    vi.spyOn(progressionService, 'fetchDailyXpTotal').mockResolvedValue(null);
    vi.spyOn(progressionService, 'listRecentXpEvents').mockRejectedValue(
      new Error('Failed to load XP ledger'),
    );

    renderDashboard();

    expect(await screen.findByText(/could not load xp history/i)).toBeInTheDocument();
    expect(screen.getByText(/failed to load xp ledger/i)).toBeInTheDocument();
  });

  it('displays skippable level-up celebration and respects reduced motion', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, 'true');
    vi.spyOn(progressionService, 'fetchLifetimeXp').mockResolvedValue(0);
    vi.spyOn(progressionService, 'fetchDailyXpTotal').mockResolvedValue(null);
    vi.spyOn(progressionService, 'listRecentXpEvents').mockResolvedValue([]);

    renderDashboard();

    await screen.findByText(/no xp awards recorded yet/i);

    act(() => {
      useXpFeedbackStore.getState().showXpAward(30, 2);
    });

    expect(await screen.findByText('+30 XP')).toBeInTheDocument();
    const levelUpText = screen.getByText(/reached/i);
    expect(levelUpText.closest('[role="status"]')).not.toHaveClass('levup-panel-enter');

    await user.click(screen.getByRole('button', { name: /skip level-up notice/i }));
    await waitFor(() => {
      expect(screen.queryByText(/skip level-up notice/i)).not.toBeInTheDocument();
    });
  });
});
