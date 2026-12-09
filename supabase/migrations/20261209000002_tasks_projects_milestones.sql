-- Levup Milestone 2: Projects, Milestones, Tasks, and Task Events
-- Preserves Milestone 1 profiles and user_settings tables.

-- Shared revision bump trigger function
create or replace function public.bump_revision()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.revision = old.revision + 1;
  return new;
end;
$$;

-- 1. projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  description text not null default '',
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index if not exists idx_projects_user_status
  on public.projects (user_id, status);

alter table public.projects enable row level security;

create policy "Users can view their own projects"
  on public.projects for select to authenticated
  using (auth.uid() = user_id);

create policy "Users can create their own projects"
  on public.projects for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own projects"
  on public.projects for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own projects"
  on public.projects for delete to authenticated
  using (auth.uid() = user_id);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

create trigger projects_bump_revision
  before update on public.projects
  for each row execute function public.bump_revision();

-- 2. milestones
create table if not exists public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null,
  title text not null check (length(trim(title)) > 0),
  description text not null default '',
  status text not null default 'not_started' check (status in ('not_started', 'completed')),
  completed_at timestamptz,
  completion_history jsonb not null default '[]'::jsonb,
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint fk_milestones_project_owner
    foreign key (project_id, user_id)
    references public.projects (id, user_id)
    on delete cascade
);

create index if not exists idx_milestones_project
  on public.milestones (project_id, user_id);

alter table public.milestones enable row level security;

create policy "Users can view their own milestones"
  on public.milestones for select to authenticated
  using (auth.uid() = user_id);

create policy "Users can create their own milestones"
  on public.milestones for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own milestones"
  on public.milestones for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own milestones"
  on public.milestones for delete to authenticated
  using (auth.uid() = user_id);

create trigger milestones_set_updated_at
  before update on public.milestones
  for each row execute function public.set_updated_at();

create trigger milestones_bump_revision
  before update on public.milestones
  for each row execute function public.bump_revision();

create or replace function public.track_milestone_completion()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    if new.completed_at is null then
      new.completed_at = now();
    end if;
    new.completion_history = coalesce(new.completion_history, '[]'::jsonb) || jsonb_build_array(
      jsonb_build_object('event', 'completed', 'at', new.completed_at)
    );
  elsif new.status = 'not_started' and tg_op = 'UPDATE' and old.status = 'completed' then
    new.completed_at = null;
    new.completion_history = coalesce(new.completion_history, '[]'::jsonb) || jsonb_build_array(
      jsonb_build_object('event', 'reopened', 'at', now())
    );
  end if;
  return new;
end;
$$;

create trigger milestones_track_completion
  before insert or update on public.milestones
  for each row execute function public.track_milestone_completion();

-- 3. tasks (supports subtasks via parent_task_id)
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  milestone_id uuid references public.milestones (id) on delete set null,
  parent_task_id uuid references public.tasks (id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  description text not null default '',
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  due_at timestamptz,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed')),
  completed_at timestamptz,
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tasks_user_status_due
  on public.tasks (user_id, status, due_at);

create index if not exists idx_tasks_project
  on public.tasks (project_id) where project_id is not null;

create index if not exists idx_tasks_milestone
  on public.tasks (milestone_id) where milestone_id is not null;

create index if not exists idx_tasks_parent
  on public.tasks (parent_task_id) where parent_task_id is not null;

alter table public.tasks enable row level security;

create policy "Users can view their own tasks"
  on public.tasks for select to authenticated
  using (auth.uid() = user_id);

create policy "Users can create their own tasks"
  on public.tasks for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own tasks"
  on public.tasks for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own tasks"
  on public.tasks for delete to authenticated
  using (auth.uid() = user_id);

-- Enforce same-user ownership across project, milestone, and parent_task associations
create or replace function public.validate_task_associations()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_project_owner uuid;
  v_milestone_owner uuid;
  v_milestone_project uuid;
  v_parent_owner uuid;
begin
  if new.project_id is not null then
    select user_id into v_project_owner from public.projects where id = new.project_id;
    if v_project_owner is null or v_project_owner <> new.user_id then
      raise exception 'Task project_id must belong to the same user';
    end if;
  end if;

  if new.milestone_id is not null then
    select user_id, project_id into v_milestone_owner, v_milestone_project
    from public.milestones where id = new.milestone_id;
    if v_milestone_owner is null or v_milestone_owner <> new.user_id then
      raise exception 'Task milestone_id must belong to the same user';
    end if;
    if new.project_id is not null and v_milestone_project <> new.project_id then
      raise exception 'Task milestone_id must belong to the selected project';
    end if;
    if new.project_id is null then
      new.project_id = v_milestone_project;
    end if;
  end if;

  if new.parent_task_id is not null then
    if new.parent_task_id = new.id then
      raise exception 'A task cannot be its own parent';
    end if;
    select user_id into v_parent_owner from public.tasks where id = new.parent_task_id;
    if v_parent_owner is null or v_parent_owner <> new.user_id then
      raise exception 'Subtask parent_task_id must belong to the same user';
    end if;
  end if;

  if new.status = 'completed' and new.completed_at is null then
    new.completed_at = now();
  elsif new.status <> 'completed' then
    new.completed_at = null;
  end if;

  return new;
end;
$$;

create trigger tasks_validate_associations
  before insert or update on public.tasks
  for each row execute function public.validate_task_associations();

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create trigger tasks_bump_revision
  before update on public.tasks
  for each row execute function public.bump_revision();

-- 4. task_events (append-only completion & activity history)
create table if not exists public.task_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  event_type text not null check (event_type in ('created', 'completed', 'reopened', 'rescheduled', 'updated')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_task_events_task
  on public.task_events (task_id, created_at desc);

create index if not exists idx_task_events_user
  on public.task_events (user_id, created_at desc);

alter table public.task_events enable row level security;

create policy "Users can view their own task events"
  on public.task_events for select to authenticated
  using (auth.uid() = user_id);

-- Task events are written by the database trigger below to preserve tamper-resistant history.
create or replace function public.log_task_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event_type text;
begin
  if tg_op = 'INSERT' then
    v_event_type := 'created';
  elsif old.status <> 'completed' and new.status = 'completed' then
    v_event_type := 'completed';
  elsif old.status = 'completed' and new.status <> 'completed' then
    v_event_type := 'reopened';
  elsif old.due_at is distinct from new.due_at then
    v_event_type := 'rescheduled';
  else
    v_event_type := 'updated';
  end if;

  insert into public.task_events (task_id, user_id, event_type, metadata)
  values (
    new.id,
    new.user_id,
    v_event_type,
    jsonb_build_object(
      'status', new.status,
      'priority', new.priority,
      'due_at', new.due_at,
      'revision', new.revision
    )
  );

  return new;
end;
$$;

create trigger tasks_log_event
  after insert or update on public.tasks
  for each row execute function public.log_task_event();

-- Grant table privileges to authenticated users (row ownership enforced by RLS)
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.projects to authenticated;
grant select, insert, update, delete on table public.milestones to authenticated;
grant select, insert, update, delete on table public.tasks to authenticated;
grant select on table public.task_events to authenticated;

notify pgrst, 'reload schema';
