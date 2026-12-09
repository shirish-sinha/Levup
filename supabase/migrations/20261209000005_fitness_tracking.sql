-- Levup Milestone 4: Fitness Tracking (exercises, workouts, workout_sets)
-- Apply this migration in your Supabase SQL Editor before using live Fitness tracking.
-- Does not store body weight, body measurements, calories, or health data.

-- 1. exercises (personal exercise library)
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  exercise_type text not null check (exercise_type in ('weightlifting', 'bodyweight')),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_exercises_user_name_unique
  on public.exercises (user_id, lower(trim(name)));

create index if not exists idx_exercises_user_archived
  on public.exercises (user_id, is_archived);

alter table public.exercises enable row level security;

create policy "Users can view their own exercises"
  on public.exercises for select to authenticated
  using (auth.uid() = user_id);

create policy "Users can create their own exercises"
  on public.exercises for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own exercises"
  on public.exercises for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own exercises"
  on public.exercises for delete to authenticated
  using (auth.uid() = user_id);

create trigger exercises_set_updated_at
  before update on public.exercises
  for each row execute function public.set_updated_at();

-- 2. workouts
create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default '',
  notes text not null default '',
  performed_at timestamptz not null default now(),
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_workouts_user_performed
  on public.workouts (user_id, performed_at desc);

alter table public.workouts enable row level security;

create policy "Users can view their own workouts"
  on public.workouts for select to authenticated
  using (auth.uid() = user_id);

create policy "Users can create their own workouts"
  on public.workouts for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own workouts"
  on public.workouts for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own workouts"
  on public.workouts for delete to authenticated
  using (auth.uid() = user_id);

create trigger workouts_set_updated_at
  before update on public.workouts
  for each row execute function public.set_updated_at();

create trigger workouts_bump_revision
  before update on public.workouts
  for each row execute function public.bump_revision();

-- 3. workout_sets
create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  set_order integer not null check (set_order >= 1),
  reps integer check (reps is null or reps > 0),
  weight_kg numeric(6,2) check (weight_kg is null or weight_kg >= 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds > 0),
  created_at timestamptz not null default now(),
  constraint workout_sets_has_metric check (reps is not null or duration_seconds is not null)
);

create index if not exists idx_workout_sets_workout
  on public.workout_sets (workout_id, set_order);

create index if not exists idx_workout_sets_exercise
  on public.workout_sets (exercise_id, user_id);

alter table public.workout_sets enable row level security;

create policy "Users can view their own workout sets"
  on public.workout_sets for select to authenticated
  using (auth.uid() = user_id);

create policy "Users can create their own workout sets"
  on public.workout_sets for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own workout sets"
  on public.workout_sets for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own workout sets"
  on public.workout_sets for delete to authenticated
  using (auth.uid() = user_id);

-- Enforce same-user ownership of workout_id & exercise_id and exercise-type set constraints
create or replace function public.validate_workout_set()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_workout_owner uuid;
  v_exercise_owner uuid;
  v_exercise_type text;
begin
  select user_id into v_workout_owner from public.workouts where id = new.workout_id;
  if v_workout_owner is null or v_workout_owner <> new.user_id then
    raise exception 'Workout set workout_id must belong to the same user';
  end if;

  select user_id, exercise_type into v_exercise_owner, v_exercise_type
  from public.exercises where id = new.exercise_id;
  if v_exercise_owner is null or v_exercise_owner <> new.user_id then
    raise exception 'Workout set exercise_id must belong to the same user';
  end if;

  if v_exercise_type = 'weightlifting' and new.reps is null then
    raise exception 'Weightlifting sets require positive reps';
  end if;

  if v_exercise_type = 'bodyweight' and new.reps is null and new.duration_seconds is null then
    raise exception 'Bodyweight sets require reps or hold duration in seconds';
  end if;

  return new;
end;
$$;

create trigger workout_sets_validate
  before insert or update on public.workout_sets
  for each row execute function public.validate_workout_set();

grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.exercises to authenticated;
grant select, insert, update, delete on table public.workouts to authenticated;
grant select, insert, update, delete on table public.workout_sets to authenticated;

notify pgrst, 'reload schema';
