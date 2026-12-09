import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session, User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { AuthContext, type AuthContextValue } from '@/features/auth/authContext';
import * as authService from '@/features/auth/authService';
import { FitnessPage } from '@/features/fitness/FitnessPage';
import * as fitnessService from '@/features/fitness/fitnessService';
import * as supabaseClientModule from '@/infrastructure/supabase/client';
import type { ExerciseRow, WorkoutRow, WorkoutSetRow } from '@/infrastructure/supabase/types';
import { RevisionConflictError } from '@/shared/utils/conflict';

const mockUser = { id: 'user-1', email: 'alex@example.com' } as User;
const mockSession = { user: mockUser } as Session;

function renderFitnessPage() {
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
          <MemoryRouter initialEntries={['/app/fitness']}>
            <Routes>
              <Route path="/app/fitness" element={<FitnessPage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

const sampleExercise: ExerciseRow = {
  id: '11111111-1111-4111-8111-111111111111',
  user_id: 'user-1',
  name: 'Goblet Squat',
  exercise_type: 'weightlifting',
  is_archived: false,
  created_at: '2026-12-09T00:00:00Z',
  updated_at: '2026-12-09T00:00:00Z',
};

const sampleWorkout: WorkoutRow = {
  id: '22222222-2222-4222-8222-222222222222',
  user_id: 'user-1',
  title: 'Morning Session',
  notes: 'Steady pace',
  performed_at: '2026-12-09T09:00:00Z',
  revision: 1,
  created_at: '2026-12-09T09:00:00Z',
  updated_at: '2026-12-09T09:00:00Z',
};

const sampleSet: WorkoutSetRow = {
  id: '33333333-3333-4333-8333-333333333333',
  user_id: 'user-1',
  workout_id: sampleWorkout.id,
  exercise_id: sampleExercise.id,
  set_order: 1,
  reps: 10,
  weight_kg: 24,
  duration_seconds: null,
  created_at: '2026-12-09T09:00:00Z',
};

describe('FitnessPage CRUD, conflicts, error & empty states', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authService, 'fetchOwnProfile').mockResolvedValue({
      id: 'user-1',
      display_name: 'Alex',
      timezone: 'UTC',
      created_at: '2026-12-09T00:00:00Z',
      updated_at: '2026-12-09T00:00:00Z',
    });
  });

  it('renders empty state and Fitness navigation links', async () => {
    vi.spyOn(fitnessService, 'listExercises').mockResolvedValue([]);
    vi.spyOn(fitnessService, 'listWorkouts').mockResolvedValue([]);
    vi.spyOn(fitnessService, 'listWorkoutSets').mockResolvedValue([]);

    renderFitnessPage();

    expect(await screen.findByText(/no workouts logged yet/i)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /fitness/i }).length).toBe(2);
  });

  it('creates and deletes a workout with ConfirmDialog and client UUID', async () => {
    const user = userEvent.setup();
    vi.spyOn(fitnessService, 'listExercises').mockResolvedValue([sampleExercise]);
    vi.spyOn(fitnessService, 'listWorkouts').mockResolvedValue([sampleWorkout]);
    vi.spyOn(fitnessService, 'listWorkoutSets').mockResolvedValue([sampleSet]);

    const createSpy = vi.spyOn(fitnessService, 'createWorkout').mockResolvedValue({
      workout: { ...sampleWorkout, id: '44444444-4444-4444-8444-444444444444', title: 'Evening' },
      sets: [sampleSet],
    });
    const deleteSpy = vi.spyOn(fitnessService, 'deleteWorkout').mockResolvedValue(undefined);

    renderFitnessPage();

    expect(await screen.findByText('Morning Session')).toBeInTheDocument();

    // Log new workout
    await user.click(screen.getByRole('button', { name: /log workout/i }));
    await user.type(screen.getByLabelText(/title \(optional\)/i), 'Evening');
    await user.click(screen.getByRole('button', { name: /save workout/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          id: expect.stringMatching(
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
          ),
          title: 'Evening',
        }),
      );
    });

    // Delete workout requires confirmation
    await user.click(screen.getByRole('button', { name: /delete morning session/i }));
    expect(screen.getByRole('heading', { name: /delete workout\?/i })).toBeInTheDocument();
    expect(deleteSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /^delete workout$/i }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('user-1', sampleWorkout.id);
    });
  });

  it('surfaces RevisionConflictError on workout edit and displays load errors', async () => {
    const user = userEvent.setup();
    vi.spyOn(fitnessService, 'listExercises').mockResolvedValue([sampleExercise]);
    vi.spyOn(fitnessService, 'listWorkouts').mockResolvedValue([sampleWorkout]);
    vi.spyOn(fitnessService, 'listWorkoutSets').mockResolvedValue([sampleSet]);

    vi.spyOn(fitnessService, 'updateWorkout').mockRejectedValueOnce(
      new RevisionConflictError<WorkoutRow>({
        entityType: 'workout',
        entityId: sampleWorkout.id,
        expectedRevision: 1,
        serverRecord: { ...sampleWorkout, title: 'Updated elsewhere', revision: 2 },
      }),
    );

    renderFitnessPage();

    await user.click(await screen.findByRole('button', { name: /edit morning session/i }));
    await user.click(screen.getByRole('button', { name: /save workout/i }));

    expect(await screen.findByText(/update conflict detected/i)).toBeInTheDocument();
  });

  it('displays error banner when fitness query fails', async () => {
    vi.spyOn(fitnessService, 'listExercises').mockResolvedValue([]);
    vi.spyOn(fitnessService, 'listWorkouts').mockRejectedValue(
      new Error("Could not find the table 'public.workouts' in the schema cache"),
    );
    vi.spyOn(fitnessService, 'listWorkoutSets').mockResolvedValue([]);

    renderFitnessPage();

    expect(await screen.findByText(/could not load fitness data/i)).toBeInTheDocument();
  });

  it('uses single atomic RPC for workout save so failure leaves no partial table writes', async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'Weightlifting sets require positive reps' },
    });
    const fromMock = vi.fn();

    vi.spyOn(supabaseClientModule, 'requireSupabaseClient').mockReturnValue({
      rpc: rpcMock,
      from: fromMock,
    } as unknown as ReturnType<typeof supabaseClientModule.requireSupabaseClient>);

    await expect(
      fitnessService.createWorkout('user-1', {
        id: '55555555-5555-4555-8555-555555555555',
        title: 'Leg day',
        notes: '',
        performed_at: '2026-12-09T10:00:00.000Z',
        sets: [
          {
            exercise_id: sampleExercise.id,
            set_order: 1,
            reps: 5,
            weight_kg: 50,
            duration_seconds: null,
          },
        ],
      }),
    ).rejects.toThrow(/weightlifting sets require positive reps/i);

    expect(rpcMock).toHaveBeenCalledWith(
      'save_workout_with_sets',
      expect.objectContaining({ p_expected_revision: null }),
    );
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('rejects stale-revision edits from atomic RPC with RevisionConflictError', async () => {
    const serverLatest: WorkoutRow = { ...sampleWorkout, revision: 3 };
    const rpcMock = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'REVISION_CONFLICT' },
    });
    const fromMock = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: serverLatest, error: null }),
          }),
        }),
      }),
    });

    vi.spyOn(supabaseClientModule, 'requireSupabaseClient').mockReturnValue({
      rpc: rpcMock,
      from: fromMock,
    } as unknown as ReturnType<typeof supabaseClientModule.requireSupabaseClient>);

    await expect(
      fitnessService.updateWorkout('user-1', sampleWorkout.id, 1, {
        title: 'Edited',
        notes: '',
        performed_at: '2026-12-09T10:00:00.000Z',
        sets: [
          {
            exercise_id: sampleExercise.id,
            set_order: 1,
            reps: 8,
            weight_kg: 30,
            duration_seconds: null,
          },
        ],
      }),
    ).rejects.toThrow(RevisionConflictError);
  });

  it('shows friendly message suggesting archive when deleting an exercise with logged sets', async () => {
    const fromMock = vi.fn().mockReturnValue({
      delete: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({
            error: { code: '23503', message: 'violates foreign key constraint' },
          }),
        }),
      }),
    });

    vi.spyOn(supabaseClientModule, 'requireSupabaseClient').mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof supabaseClientModule.requireSupabaseClient>);

    await expect(fitnessService.deleteExercise('user-1', sampleExercise.id)).rejects.toThrow(
      /archive it instead/i,
    );
  });
});
