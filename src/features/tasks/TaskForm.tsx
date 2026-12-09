import { useState, type FormEvent } from 'react';
import type {
  MilestoneRow,
  ProjectRow,
  TaskPriority,
  TaskRow,
  TaskSize,
  TaskStatus,
} from '@/infrastructure/supabase/types';
import { Button } from '@/shared/components/Button';
import { Input } from '@/shared/components/Input';
import { StatusBanner } from '@/shared/components/StatusBanner';
import { createTaskSchema, updateTaskSchema } from './validation';

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalDatetimeInput(val: string): string | null {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export interface TaskFormValues {
  title: string;
  description: string;
  priority: TaskPriority;
  size: TaskSize;
  due_at: string | null;
  status: TaskStatus;
  project_id: string | null;
  milestone_id: string | null;
}

export function TaskForm({
  initialTask,
  projects,
  milestones,
  defaultProjectId = null,
  onSubmit,
  onCancel,
  isSubmitting = false,
  submitLabel,
}: {
  initialTask?: TaskRow | null;
  projects: readonly ProjectRow[];
  milestones: readonly MilestoneRow[];
  defaultProjectId?: string | null;
  onSubmit: (values: TaskFormValues) => Promise<void> | void;
  onCancel?: () => void;
  isSubmitting?: boolean;
  submitLabel?: string;
}) {
  const [title, setTitle] = useState(initialTask?.title ?? '');
  const [description, setDescription] = useState(initialTask?.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(initialTask?.priority ?? 'medium');
  const [size, setSize] = useState<TaskSize>(initialTask?.size ?? 'small');
  const [dueLocal, setDueLocal] = useState(toLocalDatetimeInput(initialTask?.due_at ?? null));
  const [status, setStatus] = useState<TaskStatus>(initialTask?.status ?? 'not_started');
  const [projectId, setProjectId] = useState<string>(initialTask?.project_id ?? defaultProjectId ?? '');
  const [milestoneId, setMilestoneId] = useState<string>(initialTask?.milestone_id ?? '');
  const [titleError, setTitleError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const availableMilestones = milestones.filter((m) => (projectId ? m.project_id === projectId : false));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTitleError(undefined);
    setFormError(null);

    const payload: TaskFormValues = {
      title,
      description,
      priority,
      size,
      due_at: fromLocalDatetimeInput(dueLocal),
      status,
      project_id: projectId || null,
      milestone_id: projectId && milestoneId ? milestoneId : null,
    };

    const schema = initialTask ? updateTaskSchema : createTaskSchema;
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setTitleError(flat.title?.[0]);
      if (!flat.title?.[0]) {
        setFormError('Please check the task details and try again.');
      }
      return;
    }

    await onSubmit(payload);
    if (!initialTask) {
      setTitle('');
      setDescription('');
      setDueLocal('');
      setPriority('medium');
      setSize('small');
      setMilestoneId('');
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {formError ? <StatusBanner tone="error">{formError}</StatusBanner> : null}

      <Input
        label="Task title"
        name="title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        error={titleError}
        placeholder="What would you like to focus on?"
        required
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="task-description" className="text-sm font-medium text-[var(--text-main)]">
          Notes (optional)
        </label>
        <textarea
          id="task-description"
          name="description"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Add helpful context if needed"
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2 text-sm text-[var(--text-main)] placeholder:text-[var(--text-secondary)]"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="task-priority" className="text-sm font-medium text-[var(--text-main)]">
            Priority
          </label>
          <select
            id="task-priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-main)]"
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="task-size" className="text-sm font-medium text-[var(--text-main)]">
            Size (optional)
          </label>
          <select
            id="task-size"
            value={size}
            onChange={(e) => setSize(e.target.value as TaskSize)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-main)]"
          >
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="task-due" className="text-sm font-medium text-[var(--text-main)]">
            Due date &amp; time
          </label>
          <input
            id="task-due"
            type="datetime-local"
            value={dueLocal}
            onChange={(e) => setDueLocal(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
          />
        </div>

        {initialTask ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="task-status" className="text-sm font-medium text-[var(--text-main)]">
              Status
            </label>
            <select
              id="task-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-main)]"
            >
              <option value="not_started">Not started</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="task-project" className="text-sm font-medium text-[var(--text-main)]">
            Project (optional)
          </label>
          <select
            id="task-project"
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setMilestoneId('');
            }}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-main)]"
          >
            <option value="">No project</option>
            {projects
              .filter((p) => p.status !== 'archived' || p.id === projectId)
              .map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="task-milestone" className="text-sm font-medium text-[var(--text-main)]">
            Milestone (optional)
          </label>
          <select
            id="task-milestone"
            value={milestoneId}
            disabled={!projectId || availableMilestones.length === 0}
            onChange={(e) => setMilestoneId(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-[var(--text-main)] disabled:opacity-50"
          >
            <option value="">No milestone</option>
            {availableMilestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : (submitLabel ?? (initialTask ? 'Save changes' : 'Add task'))}
        </Button>
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
