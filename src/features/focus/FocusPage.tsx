import * as LabelPrimitive from '@radix-ui/react-label';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Coffee, Pause, Play, RotateCcw, Square, Timer } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AppShell } from '@/app/layouts/AppShell';
import { useAuth } from '@/features/auth/useAuth';
import { refreshProgressionAndNotify } from '@/features/progression/useXpFeedbackStore';
import { listTasks } from '@/features/tasks/taskService';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { Input } from '@/shared/components/Input';
import { LoadingState } from '@/shared/components/LoadingState';
import { StatusBanner } from '@/shared/components/StatusBanner';
import { calculateFocusStats } from './focusStats';
import { listFocusSessions, recordFocusSession } from './focusService';
import { playGentleChime } from './playGentleChime';
import { computeElapsedMs, computeRemainingMs, formatDurationClock } from './timerEngine';
import { isFocusSessionActive, useFocusStore } from './useFocusStore';
import { FOCUS_PRESETS, focusConfigSchema } from './validation';

export function FocusPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const {
    timer,
    config,
    soundEnabled,
    setConfig,
    setSoundEnabled,
    setLinkedTaskId,
    syncUserContext,
    startSession,
    pauseSession,
    resumeSession,
    resetSession,
    syncNow,
    markRecorded,
  } = useFocusStore();

  const [now, setNow] = useState(() => Date.now());
  const [confirmAction, setConfirmAction] = useState<'end_early' | 'reset' | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [completionError, setCompletionError] = useState<string | null>(null);

  // Custom duration form state
  const [focusMinutesDraft, setFocusMinutesDraft] = useState(String(config.focusMinutes));
  const [breakMinutesDraft, setBreakMinutesDraft] = useState(String(config.breakMinutes));
  const [longBreakEnabledDraft, setLongBreakEnabledDraft] = useState(config.longBreakEnabled);
  const [sessionsBeforeLongDraft, setSessionsBeforeLongDraft] = useState(
    String(config.sessionsBeforeLongBreak),
  );
  const [longBreakMinutesDraft, setLongBreakMinutesDraft] = useState(
    String(config.longBreakMinutes),
  );
  const [configError, setConfigError] = useState<string | null>(null);
  const [configSavedMsg, setConfigSavedMsg] = useState<string | null>(null);

  const recordingStartedRef = useRef(false);

  const tasksQuery = useQuery({
    queryKey: ['tasks', user?.id],
    queryFn: () => listTasks(user!.id),
    enabled: Boolean(user?.id),
  });

  const sessionsQuery = useQuery({
    queryKey: ['focus_sessions', user?.id],
    queryFn: () => listFocusSessions(user!.id),
    enabled: Boolean(user?.id),
  });

  const recordMutation = useMutation({
    mutationFn: (input: Parameters<typeof recordFocusSession>[1]) =>
      recordFocusSession(user!.id, input),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['focus_sessions', user?.id] });
      if (saved.status === 'completed') {
        markRecorded(saved.session_type === 'focus');
        if (saved.session_type === 'focus' && user?.id) {
          void refreshProgressionAndNotify(user.id, queryClient, 'focus', saved.id);
        }
        setCompletionError(null);
      } else {
        setConfirmAction(null);
        setConfirmError(null);
        resetSession('focus');
      }
    },
    onError: (err, variables) => {
      const msg = err instanceof Error ? err.message : 'Unable to save focus session.';
      if (variables.status === 'ended_early') {
        setConfirmError(msg);
      } else {
        recordingStartedRef.current = false;
        setCompletionError(msg);
      }
    },
  });

  // Ensure persisted timer belongs to the currently authenticated user
  useEffect(() => {
    syncUserContext(user?.id ?? null);
  }, [user?.id, syncUserContext]);

  // Sync on mount and whenever tab becomes visible
  useEffect(() => {
    const handleSync = () => {
      const ts = Date.now();
      setNow(ts);
      syncNow(ts);
    };
    handleSync();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleSync();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [syncNow]);

  // Interval only triggers re-renders; remaining time is always derived from timestamps.
  useEffect(() => {
    if (timer.status !== 'running') return;
    const id = window.setInterval(() => {
      const ts = Date.now();
      setNow(ts);
      syncNow(ts);
    }, 250);
    return () => window.clearInterval(id);
  }, [timer.status, syncNow]);

  // Record natural completion once
  useEffect(() => {
    if (timer.status !== 'completed') {
      recordingStartedRef.current = false;
      return;
    }
    if (timer.recorded || recordingStartedRef.current || !user?.id || !timer.sessionStartedAt) {
      return;
    }
    recordingStartedRef.current = true;
    if (soundEnabled) {
      playGentleChime();
    }
    recordMutation.mutate({
      id: timer.sessionId ?? undefined,
      task_id: timer.mode === 'focus' ? timer.linkedTaskId : null,
      started_at: new Date(timer.sessionStartedAt).toISOString(),
      planned_duration_ms: timer.plannedDurationMs,
      actual_duration_ms: timer.plannedDurationMs,
      session_type: timer.mode,
      status: 'completed',
    });
  }, [
    timer.sessionId,
    timer.status,
    timer.recorded,
    timer.sessionStartedAt,
    timer.plannedDurationMs,
    timer.mode,
    timer.linkedTaskId,
    user?.id,
    soundEnabled,
    recordMutation,
  ]);

  const remainingMs = computeRemainingMs(timer, now);
  const elapsedMs = computeElapsedMs(timer, now);
  const progressPercent =
    timer.plannedDurationMs > 0
      ? Math.min(100, Math.max(0, Math.round((elapsedMs / timer.plannedDurationMs) * 100)))
      : 0;

  const isActive = isFocusSessionActive(timer.status);
  const selectableTasks = (tasksQuery.data ?? []).filter(
    (t) => t.status !== 'completed' && t.parent_task_id === null,
  );
  const taskNameMap = new Map((tasksQuery.data ?? []).map((t) => [t.id, t.title]));
  const sessions = sessionsQuery.data ?? [];
  const stats = calculateFocusStats(sessions);

  function applyPreset(focusMinutes: number, breakMinutes: number) {
    if (isActive) return;
    const next = { ...config, focusMinutes, breakMinutes };
    setConfig(next);
    setFocusMinutesDraft(String(focusMinutes));
    setBreakMinutesDraft(String(breakMinutes));
    setConfigError(null);
    setConfigSavedMsg(null);
  }

  function handleCustomConfigSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setConfigError(null);
    setConfigSavedMsg(null);

    const parsed = focusConfigSchema.safeParse({
      focusMinutes: Number(focusMinutesDraft),
      breakMinutes: Number(breakMinutesDraft),
      longBreakEnabled: longBreakEnabledDraft,
      sessionsBeforeLongBreak: Number(sessionsBeforeLongDraft),
      longBreakMinutes: Number(longBreakMinutesDraft),
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setConfigError(firstIssue?.message ?? 'Invalid timer durations.');
      return;
    }

    setConfig(parsed.data);
    setConfigSavedMsg('Timer settings updated.');
  }

  function handleConfirmAction() {
    if (confirmAction === 'reset') {
      setConfirmAction(null);
      setConfirmError(null);
      resetSession('focus');
      return;
    }
    if (confirmAction === 'end_early' && timer.sessionStartedAt) {
      const ts = Date.now();
      const actualMs = computeElapsedMs(timer, ts);
      recordMutation.mutate({
        id: timer.sessionId ?? undefined,
        task_id: timer.mode === 'focus' ? timer.linkedTaskId : null,
        started_at: new Date(timer.sessionStartedAt).toISOString(),
        planned_duration_ms: timer.plannedDurationMs,
        actual_duration_ms: actualMs,
        session_type: timer.mode,
        status: 'ended_early',
      });
    }
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-main)]">
              Focus
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Settle into a calm, timestamp-accurate focus or break session.
            </p>
          </div>
        </div>

        {/* Statistics */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card interactive>
            <p className="text-xs font-medium text-[var(--text-secondary)]">Today&apos;s focus</p>
            <p className="mt-2 text-2xl font-semibold text-[var(--text-main)]">
              {stats.todayFocusMinutes} min
            </p>
          </Card>
          <Card interactive>
            <p className="text-xs font-medium text-[var(--text-secondary)]">This week</p>
            <p className="mt-2 text-2xl font-semibold text-[var(--text-main)]">
              {stats.weekFocusMinutes} min
            </p>
          </Card>
          <Card interactive>
            <p className="text-xs font-medium text-[var(--text-secondary)]">Completed sessions</p>
            <p className="mt-2 text-2xl font-semibold text-[var(--text-main)]">
              {stats.completedSessionsCount}
            </p>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-5">
          {/* Main Timer Card */}
          <Card className="flex flex-col items-center gap-6 lg:col-span-3">
            <div className="flex w-full items-center justify-between">
              <span className="inline-flex items-center gap-2 rounded-md bg-[var(--bg-elevated)] px-3 py-1 text-xs font-medium text-[var(--text-main)]">
                {timer.mode === 'focus' ? (
                  <Timer className="h-3.5 w-3.5 text-[var(--highlight)]" aria-hidden="true" />
                ) : (
                  <Coffee className="h-3.5 w-3.5 text-[var(--highlight)]" aria-hidden="true" />
                )}
                <span>{timer.mode === 'focus' ? 'Focus session' : 'Break'}</span>
              </span>
              <span className="text-xs capitalize text-[var(--text-secondary)]">
                {timer.status}
              </span>
            </div>

            <div className="flex flex-col items-center gap-3 py-2">
              <p
                data-testid="timer-clock"
                className="font-mono text-5xl font-bold tracking-tight text-[var(--text-main)] sm:text-6xl"
              >
                {formatDurationClock(remainingMs)}
              </p>

              <div
                role="progressbar"
                aria-label="Session progress"
                aria-valuenow={progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2.5 w-64 max-w-full overflow-hidden rounded-full bg-[var(--bg-canvas)] sm:w-80"
              >
                <div
                  className="levup-progress-fill h-full rounded-full bg-[var(--highlight)]"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Completion State */}
            {timer.status === 'completed' ? (
              <div className="levup-panel-enter flex w-full flex-col gap-3 rounded-lg border border-[var(--status-success-border)] bg-[var(--status-success-bg)] p-4 text-sm text-[var(--status-success-text)]">
                <p className="font-semibold">
                  {timer.mode === 'focus'
                    ? 'Focus session complete.'
                    : 'Break complete. Ready when you are.'}
                </p>
                {completionError ? (
                  <StatusBanner tone="error">{completionError}</StatusBanner>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {timer.mode === 'focus' ? (
                    <Button
                      onClick={() => {
                        resetSession('break');
                        startSession('break');
                      }}
                    >
                      <Coffee className="h-4 w-4" aria-hidden="true" />
                      <span>Start break</span>
                    </Button>
                  ) : (
                    <Button
                      onClick={() => {
                        resetSession('focus');
                        startSession('focus');
                      }}
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Start focus</span>
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => resetSession('focus')}>
                    Done
                  </Button>
                </div>
              </div>
            ) : null}

            {/* Timer Controls */}
            {timer.status !== 'completed' ? (
              <div className="flex flex-wrap items-center justify-center gap-3">
                {timer.status === 'idle' ? (
                  <>
                    <Button onClick={() => startSession('focus')}>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Start focus</span>
                    </Button>
                    <Button variant="secondary" onClick={() => startSession('break')}>
                      <Coffee className="h-4 w-4" aria-hidden="true" />
                      <span>Start break</span>
                    </Button>
                  </>
                ) : null}

                {timer.status === 'running' ? (
                  <>
                    <Button variant="secondary" onClick={() => pauseSession()}>
                      <Pause className="h-4 w-4" aria-hidden="true" />
                      <span>Pause</span>
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setConfirmError(null);
                        setConfirmAction('end_early');
                      }}
                    >
                      <Square className="h-4 w-4" aria-hidden="true" />
                      <span>End early</span>
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setConfirmError(null);
                        setConfirmAction('reset');
                      }}
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Reset</span>
                    </Button>
                  </>
                ) : null}

                {timer.status === 'paused' ? (
                  <>
                    <Button onClick={() => resumeSession()}>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Resume</span>
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setConfirmError(null);
                        setConfirmAction('end_early');
                      }}
                    >
                      <Square className="h-4 w-4" aria-hidden="true" />
                      <span>End early</span>
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setConfirmError(null);
                        setConfirmAction('reset');
                      }}
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Reset</span>
                    </Button>
                  </>
                ) : null}
              </div>
            ) : null}

            {/* Task Association */}
            <div className="w-full border-t border-[var(--border-subtle)] pt-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="focus-task-select"
                  className="text-sm font-medium text-[var(--text-main)]"
                >
                  Link to task (optional)
                </label>
                <select
                  id="focus-task-select"
                  value={timer.linkedTaskId ?? ''}
                  disabled={isActive}
                  onChange={(e) => setLinkedTaskId(e.target.value || null)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-main)] disabled:opacity-55"
                >
                  <option value="">No linked task</option>
                  {selectableTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </Card>

          {/* Presets & Custom Durations */}
          <Card className="flex flex-col gap-5 lg:col-span-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-main)]">Presets</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {FOCUS_PRESETS.map((preset) => {
                  const selected =
                    config.focusMinutes === preset.focusMinutes &&
                    config.breakMinutes === preset.breakMinutes;
                  return (
                    <Button
                      key={preset.id}
                      variant={selected ? 'primary' : 'secondary'}
                      disabled={isActive}
                      onClick={() => applyPreset(preset.focusMinutes, preset.breakMinutes)}
                    >
                      {preset.label}
                    </Button>
                  );
                })}
              </div>
            </div>

            <form
              onSubmit={handleCustomConfigSubmit}
              noValidate
              className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4"
            >
              <h2 className="text-base font-semibold text-[var(--text-main)]">Custom durations</h2>
              {configError ? <StatusBanner tone="error">{configError}</StatusBanner> : null}
              {configSavedMsg ? <StatusBanner tone="success">{configSavedMsg}</StatusBanner> : null}

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Focus (min)"
                  type="number"
                  min={1}
                  max={180}
                  disabled={isActive}
                  value={focusMinutesDraft}
                  onChange={(e) => setFocusMinutesDraft(e.target.value)}
                />
                <Input
                  label="Break (min)"
                  type="number"
                  min={1}
                  max={60}
                  disabled={isActive}
                  value={breakMinutesDraft}
                  onChange={(e) => setBreakMinutesDraft(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <LabelPrimitive.Root
                  htmlFor="long-break-switch"
                  className="text-sm font-medium text-[var(--text-main)]"
                >
                  Long break
                </LabelPrimitive.Root>
                <SwitchPrimitive.Root
                  id="long-break-switch"
                  checked={longBreakEnabledDraft}
                  disabled={isActive}
                  onCheckedChange={setLongBreakEnabledDraft}
                  className="relative h-6 w-11 shrink-0 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] data-[state=checked]:bg-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <SwitchPrimitive.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-[var(--text-main)] transition-transform data-[state=checked]:translate-x-5 data-[state=checked]:bg-[var(--accent-primary-fg)]" />
                </SwitchPrimitive.Root>
              </div>

              {longBreakEnabledDraft ? (
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="After sessions"
                    type="number"
                    min={2}
                    max={10}
                    disabled={isActive}
                    value={sessionsBeforeLongDraft}
                    onChange={(e) => setSessionsBeforeLongDraft(e.target.value)}
                  />
                  <Input
                    label="Long break (min)"
                    type="number"
                    min={5}
                    max={60}
                    disabled={isActive}
                    value={longBreakMinutesDraft}
                    onChange={(e) => setLongBreakMinutesDraft(e.target.value)}
                  />
                </div>
              ) : null}

              <Button type="submit" variant="secondary" disabled={isActive}>
                Apply durations
              </Button>
            </form>

            <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
              <div>
                <LabelPrimitive.Root
                  htmlFor="focus-sound-switch"
                  className="text-sm font-medium text-[var(--text-main)]"
                >
                  Completion chime
                </LabelPrimitive.Root>
                <p className="text-xs text-[var(--text-secondary)]">
                  Optional gentle tone when a timer finishes.
                </p>
              </div>
              <SwitchPrimitive.Root
                id="focus-sound-switch"
                checked={soundEnabled}
                onCheckedChange={setSoundEnabled}
                className="relative h-6 w-11 shrink-0 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] data-[state=checked]:bg-[var(--accent-primary)]"
              >
                <SwitchPrimitive.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-[var(--text-main)] transition-transform data-[state=checked]:translate-x-5 data-[state=checked]:bg-[var(--accent-primary-fg)]" />
              </SwitchPrimitive.Root>
            </div>
          </Card>
        </div>

        {/* Session History */}
        <Card className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-[var(--text-main)]">Session history</h2>

          {sessionsQuery.isLoading ? <LoadingState message="Loading focus history…" /> : null}

          {sessionsQuery.isError ? (
            <StatusBanner tone="error" title="Could not load focus history">
              {sessionsQuery.error instanceof Error
                ? sessionsQuery.error.message
                : 'Unable to fetch focus sessions.'}
            </StatusBanner>
          ) : null}

          {!sessionsQuery.isLoading && !sessionsQuery.isError && sessions.length === 0 ? (
            <p className="levup-panel-enter text-sm text-[var(--text-secondary)]">
              No focus sessions recorded yet. Start a session whenever you are ready.
            </p>
          ) : null}

          {sessions.length > 0 ? (
            <div className="flex flex-col gap-2">
              {sessions.slice(0, 20).map((session) => {
                const linkedTitle = session.task_id ? taskNameMap.get(session.task_id) : null;
                const actualMins = Math.max(1, Math.round(session.actual_duration_ms / 60_000));
                return (
                  <div
                    key={session.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium capitalize text-[var(--text-main)]">
                        {session.session_type} · {actualMins} min
                        {linkedTitle ? ` · ${linkedTitle}` : ''}
                      </span>
                      <span className="text-xs text-[var(--text-secondary)]">
                        {new Date(session.started_at).toLocaleString()}
                      </span>
                    </div>
                    <span className="rounded-md bg-[var(--bg-elevated)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
                      {session.status === 'ended_early' ? 'Ended early' : 'Completed'}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : null}
        </Card>
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null);
            setConfirmError(null);
          }
        }}
        title={confirmAction === 'end_early' ? 'End session early?' : 'Reset timer?'}
        description={
          confirmAction === 'end_early'
            ? 'Your elapsed time will be saved in your session history as ended early.'
            : 'This will reset the current timer without saving a session.'
        }
        confirmLabel={confirmAction === 'end_early' ? 'End Early' : 'Reset Timer'}
        cancelLabel="Keep Going"
        isPending={recordMutation.isPending}
        error={confirmError}
        onConfirm={handleConfirmAction}
      />
    </AppShell>
  );
}
