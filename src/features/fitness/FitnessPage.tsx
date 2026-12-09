import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Award, Dumbbell, Pencil, Plus, Trash2, X } from 'lucide-react';
import { lazy, Suspense, useMemo, useState, type FormEvent } from 'react';
import { AppShell } from '@/app/layouts/AppShell';
import { fetchOwnProfile } from '@/features/auth/authService';
import { useAuth } from '@/features/auth/useAuth';
import { refreshProgressionAndNotify } from '@/features/progression/useXpFeedbackStore';
import type { ExerciseRow, ExerciseType, WorkoutRow } from '@/infrastructure/supabase/types';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { ConflictBanner } from '@/shared/components/ConflictBanner';
import { Input } from '@/shared/components/Input';
import { LoadingState } from '@/shared/components/LoadingState';
import { StatusBanner } from '@/shared/components/StatusBanner';
import { isRevisionConflictError } from '@/shared/utils/conflict';
import { calculateConsistencySummary, calculateExerciseProgress } from './fitnessCalculations';
import {
  createExercise,
  createWorkout,
  deleteExercise,
  deleteWorkout,
  listExercises,
  listWorkouts,
  listWorkoutSets,
  updateExercise,
  updateWorkout,
} from './fitnessService';
import { createExerciseSchema, workoutInputSchema, type WorkoutInput } from './validation';

const ExerciseTrendChart = lazy(() =>
  import('./ExerciseTrendChart').then((m) => ({ default: m.ExerciseTrendChart })),
);

type FitnessTab = 'workouts' | 'exercises' | 'progress';

interface DraftSetRow {
  key: string;
  exercise_id: string;
  reps: string;
  weight_kg: string;
  duration_seconds: string;
}

function toLocalDatetimeInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function FitnessPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<FitnessTab>('workouts');
  const [actionError, setActionError] = useState<string | null>(null);

  // Workout form state
  const [showWorkoutForm, setShowWorkoutForm] = useState(false);
  const [editingWorkout, setEditingWorkout] = useState<WorkoutRow | null>(null);
  const [draftWorkoutId, setDraftWorkoutId] = useState<string>(() => crypto.randomUUID());
  const [workoutTitle, setWorkoutTitle] = useState('');
  const [workoutNotes, setWorkoutNotes] = useState('');
  const [performedAtLocal, setPerformedAtLocal] = useState(() => toLocalDatetimeInput());
  const [draftSets, setDraftSets] = useState<DraftSetRow[]>([]);
  const [workoutConflict, setWorkoutConflict] = useState<{
    workoutId: string;
    serverRecord: WorkoutRow;
    pendingInput: WorkoutInput;
    message: string;
  } | null>(null);

  // Delete workout & exercise confirmation
  const [pendingDeleteWorkout, setPendingDeleteWorkout] = useState<WorkoutRow | null>(null);
  const [pendingDeleteExercise, setPendingDeleteExercise] = useState<ExerciseRow | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Exercise library state
  const [exerciseName, setExerciseName] = useState('');
  const [exerciseType, setExerciseType] = useState<ExerciseType>('weightlifting');
  const [showArchivedExercises, setShowArchivedExercises] = useState(false);
  const [editingExercise, setEditingExercise] = useState<ExerciseRow | null>(null);

  // Progress tab state
  const [selectedProgressExerciseId, setSelectedProgressExerciseId] = useState<string>('');

  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => fetchOwnProfile(user!.id),
    enabled: Boolean(user?.id),
  });

  const exercisesQuery = useQuery({
    queryKey: ['exercises', user?.id],
    queryFn: () => listExercises(user!.id),
    enabled: Boolean(user?.id),
  });

  const workoutsQuery = useQuery({
    queryKey: ['workouts', user?.id],
    queryFn: () => listWorkouts(user!.id),
    enabled: Boolean(user?.id),
  });

  const setsQuery = useQuery({
    queryKey: ['workout_sets', user?.id],
    queryFn: () => listWorkoutSets(user!.id),
    enabled: Boolean(user?.id),
  });

  const invalidateFitness = () => {
    void queryClient.invalidateQueries({ queryKey: ['exercises', user?.id] });
    void queryClient.invalidateQueries({ queryKey: ['workouts', user?.id] });
    void queryClient.invalidateQueries({ queryKey: ['workout_sets', user?.id] });
  };

  const createExerciseMutation = useMutation({
    mutationFn: (input: { name: string; exercise_type: ExerciseType }) =>
      createExercise(user!.id, input),
    onSuccess: () => {
      invalidateFitness();
      setExerciseName('');
      setActionError(null);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Unable to create exercise.');
    },
  });

  const updateExerciseMutation = useMutation({
    mutationFn: (params: {
      id: string;
      patch: { name?: string; exercise_type?: ExerciseType; is_archived?: boolean };
    }) => updateExercise(user!.id, params.id, params.patch),
    onSuccess: () => {
      invalidateFitness();
      setEditingExercise(null);
      setActionError(null);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Unable to update exercise.');
    },
  });

  const createWorkoutMutation = useMutation({
    mutationFn: (input: WorkoutInput) => createWorkout(user!.id, input),
    onSuccess: (saved) => {
      invalidateFitness();
      if (user?.id) {
        void refreshProgressionAndNotify(user.id, queryClient, 'workout', saved.workout.id);
      }
      setShowWorkoutForm(false);
      setWorkoutTitle('');
      setWorkoutNotes('');
      setDraftSets([]);
      setDraftWorkoutId(crypto.randomUUID());
      setActionError(null);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Unable to log workout.');
    },
  });

  const updateWorkoutMutation = useMutation({
    mutationFn: (params: { workoutId: string; revision: number; input: WorkoutInput }) =>
      updateWorkout(user!.id, params.workoutId, params.revision, params.input),
    onSuccess: () => {
      invalidateFitness();
      setEditingWorkout(null);
      setShowWorkoutForm(false);
      setWorkoutConflict(null);
      setActionError(null);
    },
    onError: (err, variables) => {
      if (isRevisionConflictError<WorkoutRow>(err) && err.serverRecord) {
        setWorkoutConflict({
          workoutId: variables.workoutId,
          serverRecord: err.serverRecord,
          pendingInput: variables.input,
          message: err.message,
        });
      } else {
        setActionError(err instanceof Error ? err.message : 'Unable to update workout.');
      }
    },
  });

  const deleteWorkoutMutation = useMutation({
    mutationFn: (workoutId: string) => deleteWorkout(user!.id, workoutId),
    onSuccess: () => {
      invalidateFitness();
      setPendingDeleteWorkout(null);
      setDeleteError(null);
    },
    onError: (err) => {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete workout.');
    },
  });

  const deleteExerciseMutation = useMutation({
    mutationFn: (exerciseId: string) => deleteExercise(user!.id, exerciseId),
    onSuccess: () => {
      invalidateFitness();
      setPendingDeleteExercise(null);
      setDeleteError(null);
    },
    onError: (err) => {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete exercise.');
    },
  });

  const exercises = useMemo(() => exercisesQuery.data ?? [], [exercisesQuery.data]);
  const activeExercises = useMemo(() => exercises.filter((e) => !e.is_archived), [exercises]);
  const workouts = useMemo(() => workoutsQuery.data ?? [], [workoutsQuery.data]);
  const allSets = useMemo(() => setsQuery.data ?? [], [setsQuery.data]);
  const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  const userTimezone = profileQuery.data?.timezone ?? 'UTC';
  const consistency = useMemo(
    () => calculateConsistencySummary(workouts, new Date(), userTimezone),
    [workouts, userTimezone],
  );

  const progressByExerciseId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateExerciseProgress>>();
    for (const ex of exercises) {
      map.set(ex.id, calculateExerciseProgress(ex, workouts, allSets));
    }
    return map;
  }, [exercises, workouts, allSets]);

  const personalBestSetIds = useMemo(() => {
    const ids = new Set<string>();
    for (const summary of progressByExerciseId.values()) {
      if (summary.personalBestSetId) ids.add(summary.personalBestSetId);
    }
    return ids;
  }, [progressByExerciseId]);

  const activeProgressExercise =
    exerciseMap.get(selectedProgressExerciseId) ?? exercises[0] ?? null;
  const activeProgressSummary = activeProgressExercise
    ? progressByExerciseId.get(activeProgressExercise.id) ?? null
    : null;

  function openNewWorkoutForm() {
    setEditingWorkout(null);
    setDraftWorkoutId(crypto.randomUUID());
    setWorkoutTitle('');
    setWorkoutNotes('');
    setPerformedAtLocal(toLocalDatetimeInput());
    setDraftSets(
      activeExercises[0]
        ? [
            {
              key: crypto.randomUUID(),
              exercise_id: activeExercises[0].id,
              reps: '10',
              weight_kg: activeExercises[0].exercise_type === 'weightlifting' ? '20' : '',
              duration_seconds: '',
            },
          ]
        : [],
    );
    setShowWorkoutForm(true);
    setActionError(null);
  }

  function openEditWorkoutForm(workout: WorkoutRow) {
    const workoutSets = allSets
      .filter((s) => s.workout_id === workout.id)
      .sort((a, b) => a.set_order - b.set_order);
    setEditingWorkout(workout);
    setWorkoutTitle(workout.title);
    setWorkoutNotes(workout.notes);
    setPerformedAtLocal(toLocalDatetimeInput(workout.performed_at));
    setDraftSets(
      workoutSets.map((s) => ({
        key: s.id,
        exercise_id: s.exercise_id,
        reps: s.reps !== null ? String(s.reps) : '',
        weight_kg: s.weight_kg !== null ? String(s.weight_kg) : '',
        duration_seconds: s.duration_seconds !== null ? String(s.duration_seconds) : '',
      })),
    );
    setShowWorkoutForm(true);
    setActionError(null);
  }

  function addDraftSetRow() {
    const defaultEx = activeExercises[0];
    if (!defaultEx) return;
    setDraftSets((prev) => [
      ...prev,
      {
        key: crypto.randomUUID(),
        exercise_id: prev[prev.length - 1]?.exercise_id ?? defaultEx.id,
        reps: '10',
        weight_kg: defaultEx.exercise_type === 'weightlifting' ? '20' : '',
        duration_seconds: '',
      },
    ]);
  }

  function handleWorkoutSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);

    const parsedDate = new Date(performedAtLocal);
    if (Number.isNaN(parsedDate.getTime())) {
      setActionError('Please enter a valid workout date and time.');
      return;
    }

    const input: WorkoutInput = {
      id: editingWorkout ? undefined : draftWorkoutId,
      title: workoutTitle,
      notes: workoutNotes,
      performed_at: parsedDate.toISOString(),
      sets: draftSets.map((row, index) => {
        const ex = exerciseMap.get(row.exercise_id);
        const repsVal = row.reps.trim() ? Number(row.reps) : null;
        const weightVal =
          ex?.exercise_type === 'weightlifting' && row.weight_kg.trim()
            ? Number(row.weight_kg)
            : null;
        const durVal =
          ex?.exercise_type === 'bodyweight' && row.duration_seconds.trim()
            ? Number(row.duration_seconds)
            : null;
        return {
          exercise_id: row.exercise_id,
          set_order: index + 1,
          reps: repsVal,
          weight_kg: weightVal,
          duration_seconds: durVal,
        };
      }),
    };

    const parsed = workoutInputSchema.safeParse(input);
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? 'Please check your workout sets.');
      return;
    }

    if (editingWorkout) {
      updateWorkoutMutation.mutate({
        workoutId: editingWorkout.id,
        revision: editingWorkout.revision,
        input,
      });
    } else {
      createWorkoutMutation.mutate(input);
    }
  }

  function handleExerciseCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);
    const parsed = createExerciseSchema.safeParse({
      name: exerciseName,
      exercise_type: exerciseType,
    });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? 'Invalid exercise details.');
      return;
    }
    createExerciseMutation.mutate(parsed.data);
  }

  const isLoading = exercisesQuery.isLoading || workoutsQuery.isLoading || setsQuery.isLoading;
  const loadError = exercisesQuery.error ?? workoutsQuery.error ?? setsQuery.error;

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-main)]">
              Fitness
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Log workouts at your own pace. Every movement counts, and rest days are always welcome.
            </p>
          </div>
          {tab === 'workouts' ? (
            <Button
              onClick={() => (showWorkoutForm ? setShowWorkoutForm(false) : openNewWorkoutForm())}
            >
              {showWorkoutForm ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{showWorkoutForm ? 'Close' : 'Log workout'}</span>
            </Button>
          ) : null}
        </div>

        {/* Consistency Summary */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Card interactive>
            <p className="text-xs font-medium text-[var(--text-secondary)]">Workouts this week</p>
            <p className="mt-2 text-2xl font-semibold text-[var(--text-main)]">
              {consistency.workoutsThisWeek}
            </p>
          </Card>
          <Card interactive>
            <p className="text-xs font-medium text-[var(--text-secondary)]">Workouts this month</p>
            <p className="mt-2 text-2xl font-semibold text-[var(--text-main)]">
              {consistency.workoutsThisMonth}
            </p>
          </Card>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Fitness views">
          {([
            ['workouts', 'Workouts'],
            ['exercises', 'Exercise Library'],
            ['progress', 'Progress'],
          ] as const).map(([key, label]) => (
            <Button
              key={key}
              role="tab"
              aria-selected={tab === key}
              variant={tab === key ? 'primary' : 'secondary'}
              onClick={() => setTab(key)}
            >
              {label}
            </Button>
          ))}
        </div>

        {actionError ? <StatusBanner tone="error">{actionError}</StatusBanner> : null}

        {workoutConflict ? (
          <ConflictBanner
            message={workoutConflict.message}
            isBusy={updateWorkoutMutation.isPending}
            onUseServer={() => {
              setWorkoutConflict(null);
              setEditingWorkout(null);
              setShowWorkoutForm(false);
              invalidateFitness();
            }}
            onOverwriteWithMine={() => {
              updateWorkoutMutation.mutate({
                workoutId: workoutConflict.workoutId,
                revision: workoutConflict.serverRecord.revision,
                input: workoutConflict.pendingInput,
              });
            }}
          />
        ) : null}

        {isLoading ? <LoadingState message="Loading fitness data…" /> : null}

        {loadError ? (
          <StatusBanner tone="error" title="Could not load fitness data">
            {loadError instanceof Error ? loadError.message : 'Unable to fetch fitness records.'}
          </StatusBanner>
        ) : null}

        {/* WORKOUTS TAB */}
        {!isLoading && !loadError && tab === 'workouts' ? (
          <>
            {showWorkoutForm ? (
              <Card className="levup-panel-enter">
                <h2 className="mb-4 text-base font-semibold text-[var(--text-main)]">
                  {editingWorkout ? 'Edit workout' : 'Log workout'}
                </h2>
                {activeExercises.length === 0 ? (
                  <StatusBanner tone="info" title="Add an exercise first">
                    Create at least one exercise in the{' '}
                    <button
                      type="button"
                      onClick={() => setTab('exercises')}
                      className="font-semibold underline"
                    >
                      Exercise Library
                    </button>{' '}
                    before logging sets.
                  </StatusBanner>
                ) : (
                  <form onSubmit={handleWorkoutSubmit} noValidate className="flex flex-col gap-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Input
                        label="Title (optional)"
                        value={workoutTitle}
                        onChange={(e) => setWorkoutTitle(e.target.value)}
                        placeholder="Upper body session"
                      />
                      <div className="flex flex-col gap-1.5">
                        <label
                          htmlFor="workout-performed-at"
                          className="text-sm font-medium text-[var(--text-main)]"
                        >
                          Date &amp; time
                        </label>
                        <input
                          id="workout-performed-at"
                          type="datetime-local"
                          value={performedAtLocal}
                          onChange={(e) => setPerformedAtLocal(e.target.value)}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-main)]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="workout-notes"
                        className="text-sm font-medium text-[var(--text-main)]"
                      >
                        Notes (optional)
                      </label>
                      <textarea
                        id="workout-notes"
                        rows={2}
                        value={workoutNotes}
                        onChange={(e) => setWorkoutNotes(e.target.value)}
                        placeholder="How did the session feel?"
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2 text-sm text-[var(--text-main)] placeholder:text-[var(--text-secondary)]"
                      />
                    </div>

                    <div className="flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-medium text-[var(--text-main)]">Sets</h3>
                        <Button variant="secondary" onClick={addDraftSetRow}>
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          <span>Add set</span>
                        </Button>
                      </div>

                      {draftSets.map((row, idx) => {
                        const selectedEx = exerciseMap.get(row.exercise_id);
                        const isWeightlifting = selectedEx?.exercise_type === 'weightlifting';
                        return (
                          <div
                            key={row.key}
                            className="grid items-end gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 sm:grid-cols-12"
                          >
                            <div className="sm:col-span-5">
                              <label
                                htmlFor={`set-ex-${row.key}`}
                                className="mb-1 block text-xs text-[var(--text-secondary)]"
                              >
                                Set {idx + 1} exercise
                              </label>
                              <select
                                id={`set-ex-${row.key}`}
                                value={row.exercise_id}
                                onChange={(e) =>
                                  setDraftSets((prev) =>
                                    prev.map((item) =>
                                      item.key === row.key
                                        ? { ...item, exercise_id: e.target.value }
                                        : item,
                                    ),
                                  )
                                }
                                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-sm text-[var(--text-main)]"
                              >
                                {activeExercises.map((ex) => (
                                  <option key={ex.id} value={ex.id}>
                                    {ex.name} ({ex.exercise_type})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="sm:col-span-3">
                              <Input
                                label="Reps"
                                type="number"
                                min={1}
                                value={row.reps}
                                onChange={(e) =>
                                  setDraftSets((prev) =>
                                    prev.map((item) =>
                                      item.key === row.key ? { ...item, reps: e.target.value } : item,
                                    ),
                                  )
                                }
                              />
                            </div>

                            {isWeightlifting ? (
                              <div className="sm:col-span-3">
                                <Input
                                  label="Weight (kg)"
                                  type="number"
                                  min={0}
                                  step="0.5"
                                  value={row.weight_kg}
                                  onChange={(e) =>
                                    setDraftSets((prev) =>
                                      prev.map((item) =>
                                        item.key === row.key
                                          ? { ...item, weight_kg: e.target.value }
                                          : item,
                                      ),
                                    )
                                  }
                                />
                              </div>
                            ) : (
                              <div className="sm:col-span-3">
                                <Input
                                  label="Hold (sec)"
                                  type="number"
                                  min={1}
                                  value={row.duration_seconds}
                                  onChange={(e) =>
                                    setDraftSets((prev) =>
                                      prev.map((item) =>
                                        item.key === row.key
                                          ? { ...item, duration_seconds: e.target.value }
                                          : item,
                                      ),
                                    )
                                  }
                                />
                              </div>
                            )}

                            <div className="flex justify-end sm:col-span-1">
                              <Button
                                variant="ghost"
                                onClick={() =>
                                  setDraftSets((prev) => prev.filter((item) => item.key !== row.key))
                                }
                                aria-label={`Remove set ${idx + 1}`}
                                className="px-2 py-2 text-[var(--status-error-text)]"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex gap-2">
                      <Button
                        type="submit"
                        disabled={createWorkoutMutation.isPending || updateWorkoutMutation.isPending}
                      >
                        {createWorkoutMutation.isPending || updateWorkoutMutation.isPending
                          ? 'Saving…'
                          : editingWorkout
                            ? 'Save workout'
                            : 'Save workout'}
                      </Button>
                      <Button variant="ghost" onClick={() => setShowWorkoutForm(false)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}
              </Card>
            ) : null}

            {workouts.length === 0 ? (
              <Card className="levup-panel-enter">
                <p className="text-sm text-[var(--text-secondary)]">
                  No workouts logged yet. Log a session whenever it suits you.
                </p>
              </Card>
            ) : (
              <div className="flex flex-col gap-3">
                {workouts.map((workout) => {
                  const sets = allSets
                    .filter((s) => s.workout_id === workout.id)
                    .sort((a, b) => a.set_order - b.set_order);
                  return (
                    <Card key={workout.id} interactive className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <Dumbbell
                              className="h-4 w-4 text-[var(--accent-primary)]"
                              aria-hidden="true"
                            />
                            <h3 className="text-base font-semibold text-[var(--text-main)]">
                              {workout.title || 'Workout'}
                            </h3>
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                            {new Date(workout.performed_at).toLocaleString()}
                          </p>
                          {workout.notes ? (
                            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                              {workout.notes}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 gap-1">
                          <Button
                            variant="ghost"
                            onClick={() => openEditWorkoutForm(workout)}
                            aria-label={`Edit ${workout.title || 'workout'}`}
                            className="px-2.5 py-1.5"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setDeleteError(null);
                              setPendingDeleteWorkout(workout);
                            }}
                            aria-label={`Delete ${workout.title || 'workout'}`}
                            className="px-2.5 py-1.5 text-[var(--status-error-text)]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>

                      {sets.length > 0 ? (
                        <div className="flex flex-col gap-1.5 border-t border-[var(--border-subtle)] pt-3 text-sm">
                          {sets.map((s) => {
                            const ex = exerciseMap.get(s.exercise_id);
                            const isPb = personalBestSetIds.has(s.id);
                            return (
                              <div
                                key={s.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                              >
                                <span className="text-[var(--text-main)]">
                                  {s.set_order}. {ex?.name ?? 'Exercise'}
                                </span>
                                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                                  <span>
                                    {s.reps !== null ? `${s.reps} reps` : ''}
                                    {s.weight_kg !== null ? ` × ${s.weight_kg} kg` : ''}
                                    {s.duration_seconds !== null
                                      ? ` · ${s.duration_seconds}s hold`
                                      : ''}
                                  </span>
                                  {isPb ? (
                                    <span className="inline-flex items-center gap-1 rounded bg-[var(--highlight)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--highlight-fg)]">
                                      <Award className="h-3 w-3" aria-hidden="true" />
                                      PB
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        ) : null}

        {/* EXERCISE LIBRARY TAB */}
        {!isLoading && !loadError && tab === 'exercises' ? (
          <div className="flex flex-col gap-4">
            <Card>
              <h2 className="mb-3 text-base font-semibold text-[var(--text-main)]">
                Add exercise
              </h2>
              <form
                onSubmit={handleExerciseCreate}
                noValidate
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
              >
                <div className="flex-1">
                  <Input
                    label="Exercise name"
                    value={exerciseName}
                    onChange={(e) => setExerciseName(e.target.value)}
                    placeholder="Goblet Squat"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="new-exercise-type"
                    className="text-sm font-medium text-[var(--text-main)]"
                  >
                    Type
                  </label>
                  <select
                    id="new-exercise-type"
                    value={exerciseType}
                    onChange={(e) => setExerciseType(e.target.value as ExerciseType)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-main)]"
                  >
                    <option value="weightlifting">Weightlifting</option>
                    <option value="bodyweight">Bodyweight</option>
                  </select>
                </div>
                <Button type="submit" disabled={createExerciseMutation.isPending}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add exercise</span>
                </Button>
              </form>
            </Card>

            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--text-main)]">Your exercises</h2>
              <Button
                variant="ghost"
                onClick={() => setShowArchivedExercises((p) => !p)}
                className="text-xs"
              >
                {showArchivedExercises ? 'Hide archived' : 'Show archived'}
              </Button>
            </div>

            {exercises.length === 0 ? (
              <Card className="levup-panel-enter">
                <p className="text-sm text-[var(--text-secondary)]">
                  No exercises yet. Add your first weightlifting or bodyweight exercise above.
                </p>
              </Card>
            ) : (
              <div className="flex flex-col gap-2">
                {exercises
                  .filter((e) => (showArchivedExercises ? true : !e.is_archived))
                  .map((ex) => (
                    <Card key={ex.id} className="flex flex-col gap-3 p-4">
                      {editingExercise?.id === ex.id && editingExercise ? (
                        <div className="flex flex-wrap items-end gap-3">
                          <div className="flex-1">
                            <Input
                              label="Name"
                              value={editingExercise.name}
                              onChange={(e) =>
                                setEditingExercise({ ...editingExercise, name: e.target.value })
                              }
                            />
                          </div>
                          <Button
                            onClick={() =>
                              updateExerciseMutation.mutate({
                                id: ex.id,
                                patch: { name: editingExercise.name },
                              })
                            }
                          >
                            Save
                          </Button>
                          <Button variant="ghost" onClick={() => setEditingExercise(null)}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium text-[var(--text-main)]">
                              {ex.name}
                              {ex.is_archived ? ' (Archived)' : ''}
                            </p>
                            <p className="text-xs capitalize text-[var(--text-secondary)]">
                              {ex.exercise_type}
                            </p>
                          </div>
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              onClick={() => setEditingExercise(ex)}
                              className="px-2.5 py-1.5 text-xs"
                            >
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() =>
                                updateExerciseMutation.mutate({
                                  id: ex.id,
                                  patch: { is_archived: !ex.is_archived },
                                })
                              }
                              className="px-2.5 py-1.5 text-xs"
                            >
                              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{ex.is_archived ? 'Restore' : 'Archive'}</span>
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() => {
                                setDeleteError(null);
                                setPendingDeleteExercise(ex);
                              }}
                              aria-label={`Delete exercise ${ex.name}`}
                              className="px-2.5 py-1.5 text-xs text-[var(--status-error-text)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </Button>
                          </div>
                        </div>
                      )}
                    </Card>
                  ))}
              </div>
            )}
          </div>
        ) : null}

        {/* PROGRESS TAB */}
        {!isLoading && !loadError && tab === 'progress' ? (
          <div className="flex flex-col gap-4">
            {exercises.length === 0 ? (
              <Card className="levup-panel-enter">
                <p className="text-sm text-[var(--text-secondary)]">
                  Add exercises and log workouts to view exercise trends and personal bests.
                </p>
              </Card>
            ) : (
              <>
                <Card>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="progress-exercise-select"
                      className="text-sm font-medium text-[var(--text-main)]"
                    >
                      Select exercise
                    </label>
                    <select
                      id="progress-exercise-select"
                      value={activeProgressExercise?.id ?? ''}
                      onChange={(e) => setSelectedProgressExerciseId(e.target.value)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-main)]"
                    >
                      {exercises.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name} ({ex.exercise_type})
                        </option>
                      ))}
                    </select>
                  </div>
                </Card>

                {activeProgressSummary ? (
                  <>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Card>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {activeProgressSummary.exercise.exercise_type === 'weightlifting'
                            ? 'Best weight'
                            : 'Best hold'}
                        </p>
                        <p className="mt-1 text-xl font-semibold text-[var(--text-main)]">
                          {activeProgressSummary.exercise.exercise_type === 'weightlifting'
                            ? activeProgressSummary.bestWeightKg !== null
                              ? `${activeProgressSummary.bestWeightKg} kg`
                              : '—'
                            : activeProgressSummary.bestDurationSeconds !== null
                              ? `${activeProgressSummary.bestDurationSeconds} s`
                              : '—'}
                        </p>
                      </Card>
                      <Card>
                        <p className="text-xs text-[var(--text-secondary)]">Total volume</p>
                        <p className="mt-1 text-xl font-semibold text-[var(--text-main)]">
                          {activeProgressSummary.totalVolumeKg} kg
                        </p>
                      </Card>
                      <Card>
                        <p className="text-xs text-[var(--text-secondary)]">Total reps</p>
                        <p className="mt-1 text-xl font-semibold text-[var(--text-main)]">
                          {activeProgressSummary.totalReps}
                        </p>
                      </Card>
                    </div>

                    <Card>
                      <h2 className="mb-4 text-base font-semibold text-[var(--text-main)]">
                        Trend — {activeProgressSummary.exercise.name}
                      </h2>
                      {activeProgressSummary.trendPoints.length === 0 ? (
                        <p className="text-sm text-[var(--text-secondary)]">
                          No sets logged for this exercise yet.
                        </p>
                      ) : (
                        <Suspense fallback={<LoadingState message="Loading chart…" />}>
                          <ExerciseTrendChart
                            data={activeProgressSummary.trendPoints}
                            exerciseType={activeProgressSummary.exercise.exercise_type}
                          />
                        </Suspense>
                      )}
                    </Card>
                  </>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDeleteWorkout)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDeleteWorkout(null);
            setDeleteError(null);
          }
        }}
        title="Delete workout?"
        description={`Deleting "${pendingDeleteWorkout?.title || 'this workout'}" permanently removes it and its sets.`}
        confirmLabel="Delete Workout"
        cancelLabel="Cancel"
        tone="destructive"
        isPending={deleteWorkoutMutation.isPending}
        error={deleteError}
        onConfirm={() => {
          if (pendingDeleteWorkout) {
            deleteWorkoutMutation.mutate(pendingDeleteWorkout.id);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteExercise)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDeleteExercise(null);
            setDeleteError(null);
          }
        }}
        title="Delete exercise?"
        description={`Delete "${pendingDeleteExercise?.name ?? 'this exercise'}" from your library? If it already has logged sets, archive it instead to keep your workout history.`}
        confirmLabel="Delete Exercise"
        cancelLabel="Cancel"
        tone="destructive"
        isPending={deleteExerciseMutation.isPending}
        error={deleteError}
        onConfirm={() => {
          if (pendingDeleteExercise) {
            deleteExerciseMutation.mutate(pendingDeleteExercise.id);
          }
        }}
      />
    </AppShell>
  );
}
