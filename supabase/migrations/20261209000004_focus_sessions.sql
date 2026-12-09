-- Levup Milestone 3: Focus & Pomodoro Sessions
-- Apply this migration in your Supabase SQL Editor before using live Focus history.

create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete set null,
  started_at timestamptz not null,
  planned_duration_ms integer not null check (planned_duration_ms > 0),
  actual_duration_ms integer not null check (actual_duration_ms >= 0),
  session_type text not null check (session_type in ('focus', 'break')),
  status text not null check (status in ('completed', 'ended_early')),
  created_at timestamptz not null default now()
);

create index if not exists idx_focus_sessions_user_created
  on public.focus_sessions (user_id, created_at desc);

create index if not exists idx_focus_sessions_task
  on public.focus_sessions (task_id) where task_id is not null;

alter table public.focus_sessions enable row level security;

create policy "Users can view their own focus sessions"
  on public.focus_sessions
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own focus sessions"
  on public.focus_sessions
  for insert
  to authenticated
  with check (auth.uid() = user_id);

-- Enforce same-user ownership when linking a focus session to a task
create or replace function public.validate_focus_session_task()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_task_owner uuid;
begin
  if new.task_id is not null then
    select user_id into v_task_owner from public.tasks where id = new.task_id;
    if v_task_owner is null or v_task_owner <> new.user_id then
      raise exception 'Focus session task_id must belong to the same user';
    end if;
  end if;

  return new;
end;
$$;

create trigger focus_sessions_validate_task
  before insert or update on public.focus_sessions
  for each row execute function public.validate_focus_session_task();

grant usage on schema public to authenticated;
grant select, insert on table public.focus_sessions to authenticated;

notify pgrst, 'reload schema';
