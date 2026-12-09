-- Levup Milestone 5a (Part 2): XP Ledger, Daily Cap, Lifetime XP Summary, Backfill, and Award Triggers
-- Database stores lifetime_xp only, never a level column.

-- 1. xp_events (append-only ledger)
create table if not exists public.xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_type text not null check (source_type in ('task', 'milestone', 'focus', 'workout')),
  source_id uuid not null,
  raw_xp integer not null check (raw_xp >= 0),
  xp_amount integer not null check (xp_amount >= 0),
  local_date date not null,
  created_at timestamptz not null default now(),
  unique (user_id, source_type, source_id)
);

create index if not exists idx_xp_events_user_created
  on public.xp_events (user_id, created_at desc);

alter table public.xp_events enable row level security;

create policy "Users can view their own xp events"
  on public.xp_events for select to authenticated
  using (auth.uid() = user_id);

-- 2. xp_daily_totals
create table if not exists public.xp_daily_totals (
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  earned_xp integer not null default 0 check (earned_xp >= 0 and earned_xp <= 150),
  small_task_awards integer not null default 0 check (small_task_awards >= 0),
  workout_awarded boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

alter table public.xp_daily_totals enable row level security;

create policy "Users can view their own daily xp totals"
  on public.xp_daily_totals for select to authenticated
  using (auth.uid() = user_id);

-- 3. user_xp_totals (lifetime XP only, reconcilable against xp_events)
create table if not exists public.user_xp_totals (
  user_id uuid primary key references auth.users (id) on delete cascade,
  lifetime_xp bigint not null default 0 check (lifetime_xp >= 0),
  updated_at timestamptz not null default now()
);

alter table public.user_xp_totals enable row level security;

create policy "Users can view their own lifetime xp"
  on public.user_xp_totals for select to authenticated
  using (auth.uid() = user_id);

-- Read-only grants for authenticated users (clients cannot insert/update/delete XP)
grant usage on schema public to authenticated;
grant select on table public.xp_events to authenticated;
grant select on table public.xp_daily_totals to authenticated;
grant select on table public.user_xp_totals to authenticated;

-- 4. Legacy backfill (0 XP) so previously completed items can never earn retroactive XP
insert into public.xp_events (user_id, source_type, source_id, raw_xp, xp_amount, local_date)
select user_id, 'task', id, 0, 0, coalesce(completed_at, now())::date
from public.tasks
where status = 'completed'
on conflict (user_id, source_type, source_id) do nothing;

insert into public.xp_events (user_id, source_type, source_id, raw_xp, xp_amount, local_date)
select user_id, 'milestone', id, 0, 0, coalesce(completed_at, now())::date
from public.milestones
where status = 'completed'
on conflict (user_id, source_type, source_id) do nothing;

insert into public.xp_events (user_id, source_type, source_id, raw_xp, xp_amount, local_date)
select user_id, 'focus', id, 0, 0, created_at::date
from public.focus_sessions
where session_type = 'focus' and status = 'completed'
on conflict (user_id, source_type, source_id) do nothing;

insert into public.xp_events (user_id, source_type, source_id, raw_xp, xp_amount, local_date)
select user_id, 'workout', id, 0, 0, performed_at::date
from public.workouts
on conflict (user_id, source_type, source_id) do nothing;

insert into public.user_xp_totals (user_id, lifetime_xp)
select id, 0 from auth.users
on conflict (user_id) do nothing;

-- 5. Safe timezone resolution (falls back to UTC on missing/invalid timezone)
create or replace function public.resolve_user_local_date(
  p_user_id uuid,
  p_at timestamptz
)
returns date
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tz text;
begin
  select timezone into v_tz from public.profiles where id = p_user_id;
  if v_tz is null or length(trim(v_tz)) = 0 then
    v_tz := 'UTC';
  end if;

  begin
    return (p_at at time zone v_tz)::date;
  exception when others then
    return (p_at at time zone 'UTC')::date;
  end;
end;
$$;

-- 6. Authoritative atomic XP award function (internal only, never granted to clients)
create or replace function public.award_xp_internal(
  p_user_id uuid,
  p_source_type text,
  p_source_id uuid,
  p_raw_xp integer,
  p_is_small_task boolean,
  p_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_local_date date;
  v_daily public.xp_daily_totals;
  v_effective_raw integer;
  v_remaining integer;
  v_awarded integer;
  v_next_small_count integer;
  v_next_workout_awarded boolean;
begin
  perform pg_advisory_xact_lock(hashtext(p_user_id::text));

  if exists (
    select 1 from public.xp_events
    where user_id = p_user_id
      and source_type = p_source_type
      and source_id = p_source_id
  ) then
    return;
  end if;

  v_local_date := public.resolve_user_local_date(p_user_id, coalesce(p_at, now()));

  insert into public.xp_daily_totals (user_id, local_date, earned_xp, small_task_awards, workout_awarded)
  values (p_user_id, v_local_date, 0, 0, false)
  on conflict (user_id, local_date) do nothing;

  select * into v_daily
  from public.xp_daily_totals
  where user_id = p_user_id and local_date = v_local_date
  for update;

  v_next_small_count := v_daily.small_task_awards;
  v_next_workout_awarded := v_daily.workout_awarded;

  if p_is_small_task then
    if v_daily.small_task_awards < 5 then
      v_effective_raw := greatest(0, p_raw_xp);
    elsif v_daily.small_task_awards < 10 then
      v_effective_raw := floor(greatest(0, p_raw_xp) / 2.0)::integer;
    else
      v_effective_raw := 0;
    end if;
    v_next_small_count := v_daily.small_task_awards + 1;
  elsif p_source_type = 'workout' then
    if v_daily.workout_awarded then
      v_effective_raw := 0;
    else
      v_effective_raw := greatest(0, p_raw_xp);
      v_next_workout_awarded := true;
    end if;
  else
    v_effective_raw := greatest(0, p_raw_xp);
  end if;

  v_remaining := greatest(0, 150 - v_daily.earned_xp);
  v_awarded := least(v_effective_raw, v_remaining);

  insert into public.xp_events (user_id, source_type, source_id, raw_xp, xp_amount, local_date)
  values (p_user_id, p_source_type, p_source_id, v_effective_raw, v_awarded, v_local_date);

  update public.xp_daily_totals
  set
    earned_xp = v_daily.earned_xp + v_awarded,
    small_task_awards = v_next_small_count,
    workout_awarded = v_next_workout_awarded,
    updated_at = now()
  where user_id = p_user_id and local_date = v_local_date;

  insert into public.user_xp_totals (user_id, lifetime_xp, updated_at)
  values (p_user_id, v_awarded, now())
  on conflict (user_id) do update
  set
    lifetime_xp = public.user_xp_totals.lifetime_xp + v_awarded,
    updated_at = now();
end;
$$;

-- 7. Trigger functions
create or replace function public.on_task_completed_award_xp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_raw integer;
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    v_raw := case new.size
      when 'large' then 30
      when 'medium' then 15
      else 5
    end;
    perform public.award_xp_internal(
      new.user_id,
      'task',
      new.id,
      v_raw,
      new.size = 'small',
      coalesce(new.completed_at, now())
    );
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_award_xp on public.tasks;
create trigger tasks_award_xp
  after insert or update on public.tasks
  for each row execute function public.on_task_completed_award_xp();

create or replace function public.on_milestone_completed_award_xp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    perform public.award_xp_internal(
      new.user_id,
      'milestone',
      new.id,
      50,
      false,
      coalesce(new.completed_at, now())
    );
  end if;
  return new;
end;
$$;

drop trigger if exists milestones_award_xp on public.milestones;
create trigger milestones_award_xp
  after insert or update on public.milestones
  for each row execute function public.on_milestone_completed_award_xp();

create or replace function public.on_focus_session_award_xp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_server_elapsed_ms bigint;
  v_raw integer := 0;
begin
  if new.session_type = 'focus' and new.status = 'completed' then
    -- Plausibility check: actual duration cannot exceed server-measured elapsed time (+5s tolerance)
    v_server_elapsed_ms := floor(extract(epoch from (now() - new.started_at)) * 1000)::bigint + 5000;
    if new.actual_duration_ms > 0 and new.actual_duration_ms <= v_server_elapsed_ms then
      v_raw := least(10, floor((new.actual_duration_ms::numeric / (25 * 60000)) * 10)::integer);
    end if;
    perform public.award_xp_internal(
      new.user_id,
      'focus',
      new.id,
      v_raw,
      false,
      now()
    );
  end if;
  return new;
end;
$$;

drop trigger if exists focus_sessions_award_xp on public.focus_sessions;
create trigger focus_sessions_award_xp
  after insert on public.focus_sessions
  for each row execute function public.on_focus_session_award_xp();

create or replace function public.on_workout_created_award_xp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.award_xp_internal(
    new.user_id,
    'workout',
    new.id,
    40,
    false,
    new.performed_at
  );
  return new;
end;
$$;

drop trigger if exists workouts_award_xp on public.workouts;
create trigger workouts_award_xp
  after insert on public.workouts
  for each row execute function public.on_workout_created_award_xp();

-- Revoke direct execute on internal functions from client roles
revoke all on function public.resolve_user_local_date(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.award_xp_internal(uuid, text, uuid, integer, boolean, timestamptz) from public, anon, authenticated;
revoke all on function public.on_task_completed_award_xp() from public, anon, authenticated;
revoke all on function public.on_milestone_completed_award_xp() from public, anon, authenticated;
revoke all on function public.on_focus_session_award_xp() from public, anon, authenticated;
revoke all on function public.on_workout_created_award_xp() from public, anon, authenticated;

notify pgrst, 'reload schema';
