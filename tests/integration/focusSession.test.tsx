import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session, User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { AuthContext, type AuthContextValue } from '@/features/auth/authContext';
import { FocusPage } from '@/features/focus/FocusPage';
import * as focusService from '@/features/focus/focusService';
import { createInitialTimerState } from '@/features/focus/timerEngine';
import { useFocusStore } from '@/features/focus/useFocusStore';
import { DEFAULT_FOCUS_CONFIG } from '@/features/focus/validation';
import * as taskService from '@/features/tasks/taskService';
import * as supabaseClientModule from '@/infrastructure/supabase/client';
import type { FocusSessionRow, TaskRow } from '@/infrastructure/supabase/types';

const mockUser = { id: 'user-1', email: 'alex@example.com' } as User;
const mockSession = { user: mockUser } as Session;

function renderFocusPage() {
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
          <MemoryRouter initialEntries={['/app/focus']}>
            <Routes>
              <Route path="/app/focus" element={<FocusPage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

const activeTask: TaskRow = {
  id: '22222222-2222-4222-8222-222222222222',
  user_id: 'user-1',
  project_id: null,
  milestone_id: null,
  parent_task_id: null,
  title: 'Write report',
  description: '',
  priority: 'medium',
  size: 'small',
  due_at: null,
  status: 'not_started',
  completed_at: null,
  revision: 1,
  created_at: '2026-12-09T00:00:00Z',
  updated_at: '2026-12-09T00:00:00Z',
};

const completedTask: TaskRow = {
  ...activeTask,
  id: '33333333-3333-4333-8333-333333333333',
  title: 'Already done',
  status: 'completed',
};

const sampleHistoryRow: FocusSessionRow = {
  id: '44444444-4444-4444-8444-444444444444',
  user_id: 'user-1',
  task_id: activeTask.id,
  started_at: new Date().toISOString(),
  planned_duration_ms: 25 * 60_000,
  actual_duration_ms: 25 * 60_000,
  session_type: 'focus',
  status: 'completed',
  created_at: new Date().toISOString(),
};

describe('FocusPage lifecycle, task linking, PWA update guard & error handling', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useFocusStore.setState({
      ownerUserId: 'user-1',
      timer: createInitialTimerState(25),
      config: DEFAULT_FOCUS_CONFIG,
      soundEnabled: false,
      pwaUpdatePending: false,
    });
  });

  it('links only non-completed tasks, runs start/pause/resume/end-early with confirmation, and defers PWA update', async () => {
    const user = userEvent.setup();
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([activeTask, completedTask]);
    vi.spyOn(focusService, 'listFocusSessions').mockResolvedValue([sampleHistoryRow]);
    const recordSpy = vi.spyOn(focusService, 'recordFocusSession').mockResolvedValue({
      ...sampleHistoryRow,
      id: '55555555-5555-4555-8555-555555555555',
      status: 'ended_early',
      actual_duration_ms: 1000,
    });

    useFocusStore.setState({ pwaUpdatePending: true });
    renderFocusPage();

    // Update banner is visible while idle
    expect(await screen.findByText(/a new version of levup is ready/i)).toBeInTheDocument();

    // Only non-completed top-level task is selectable
    const taskSelect = screen.getByLabelText(/link to task/i);
    expect(await screen.findByRole('option', { name: 'Write report' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Already done' })).not.toBeInTheDocument();

    await user.selectOptions(taskSelect, activeTask.id);
    await user.click(screen.getByRole('button', { name: /start focus/i }));

    // While running: task selector and presets are disabled, PWA update banner is deferred
    expect(taskSelect).toBeDisabled();
    expect(screen.getByRole('button', { name: '25 / 5' })).toBeDisabled();
    expect(screen.queryByText(/a new version of levup is ready/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /pause/i }));
    expect(screen.getByRole('button', { name: /resume/i })).toBeInTheDocument();

    // End early requires ConfirmDialog
    await user.click(screen.getByRole('button', { name: /end early/i }));
    expect(screen.getByRole('heading', { name: /end session early\?/i })).toBeInTheDocument();
    expect(recordSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /^end early$/i }));
    await waitFor(() => {
      expect(recordSpy).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          id: expect.stringMatching(
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
          ),
          task_id: activeTask.id,
          session_type: 'focus',
          status: 'ended_early',
        }),
      );
    });
  });

  it('clears persisted timer state so user A running timer is not visible to user B', async () => {
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([]);
    vi.spyOn(focusService, 'listFocusSessions').mockResolvedValue([]);

    // User A has a running timer persisted in store
    useFocusStore.setState({
      ownerUserId: 'user-A',
      timer: {
        ...createInitialTimerState(25),
        sessionId: '66666666-6666-4666-8666-666666666666',
        status: 'running',
        startedAt: Date.now() - 60_000,
        sessionStartedAt: Date.now() - 60_000,
        linkedTaskId: activeTask.id,
      },
    });

    // User B signs in (mockUser has id 'user-1')
    renderFocusPage();

    await waitFor(() => {
      const state = useFocusStore.getState();
      expect(state.ownerUserId).toBe('user-1');
      expect(state.timer.status).toBe('idle');
      expect(state.timer.sessionId).toBeNull();
      expect(state.timer.linkedTaskId).toBeNull();
    });
    expect(screen.getByRole('button', { name: /start focus/i })).toBeInTheDocument();
  });

  it('treats duplicate-key (23505) on recordFocusSession as idempotent success', async () => {
    const existingRow: FocusSessionRow = {
      ...sampleHistoryRow,
      id: '77777777-7777-4777-8777-777777777777',
    };

    const insertSingleMock = vi.fn().mockResolvedValue({
      data: null,
      error: { code: '23505', message: 'duplicate key value violates unique constraint' },
    });
    const selectSingleMock = vi.fn().mockResolvedValue({
      data: existingRow,
      error: null,
    });

    const fromMock = vi.fn().mockReturnValue({
      insert: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({ single: insertSingleMock }),
      }),
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({ single: selectSingleMock }),
        }),
      }),
    });

    vi.spyOn(supabaseClientModule, 'requireSupabaseClient').mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof supabaseClientModule.requireSupabaseClient>);

    const result = await focusService.recordFocusSession('user-1', {
      id: existingRow.id,
      task_id: activeTask.id,
      started_at: existingRow.started_at,
      planned_duration_ms: existingRow.planned_duration_ms,
      actual_duration_ms: existingRow.actual_duration_ms,
      session_type: 'focus',
      status: 'completed',
    });

    expect(result).toEqual(existingRow);
    expect(selectSingleMock).toHaveBeenCalledTimes(1);
  });

  it('displays history error and end-early mutation errors cleanly', async () => {
    const user = userEvent.setup();
    vi.spyOn(taskService, 'listTasks').mockResolvedValue([]);
    vi.spyOn(focusService, 'listFocusSessions').mockRejectedValue(
      new Error("Could not find the table 'public.focus_sessions' in the schema cache"),
    );
    vi.spyOn(focusService, 'recordFocusSession').mockRejectedValue(
      new Error('Failed to save session'),
    );

    renderFocusPage();

    expect(await screen.findByText(/could not load focus history/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /start focus/i }));
    await user.click(screen.getByRole('button', { name: /end early/i }));
    await user.click(screen.getByRole('button', { name: /^end early$/i }));

    expect(await screen.findByText(/failed to save session/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
