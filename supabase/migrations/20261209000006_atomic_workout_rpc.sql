-- Levup Milestone 4 Correction: Atomic workout + sets save RPC with revision check
-- Uses SECURITY INVOKER so RLS policies continue to apply.

create or replace function public.save_workout_with_sets(
  p_workout_id uuid,
  p_expected_revision integer,
  p_title text,
  p_notes text,
  p_performed_at timestamptz,
  p_sets jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_workout public.workouts;
  v_sets jsonb;
  v_set jsonb;
  v_order integer := 0;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_sets is null or jsonb_typeof(p_sets) <> 'array' or jsonb_array_length(p_sets) = 0 then
    raise exception 'At least one set is required';
  end if;

  if p_expected_revision is null then
    -- Idempotent create using client-generated p_workout_id
    select * into v_workout
    from public.workouts
    where id = p_workout_id and user_id = v_user_id;

    if found then
      select coalesce(jsonb_agg(to_jsonb(s) order by s.set_order), '[]'::jsonb)
      into v_sets
      from public.workout_sets s
      where s.workout_id = v_workout.id and s.user_id = v_user_id;

      return jsonb_build_object('workout', to_jsonb(v_workout), 'sets', v_sets);
    end if;

    insert into public.workouts (id, user_id, title, notes, performed_at)
    values (p_workout_id, v_user_id, coalesce(p_title, ''), coalesce(p_notes, ''), p_performed_at)
    returning * into v_workout;
  else
    -- Atomic edit with optimistic revision check (bumps revision even when only sets change)
    update public.workouts
    set
      title = coalesce(p_title, ''),
      notes = coalesce(p_notes, ''),
      performed_at = p_performed_at
    where id = p_workout_id
      and user_id = v_user_id
      and revision = p_expected_revision
    returning * into v_workout;

    if not found then
      raise exception 'REVISION_CONFLICT';
    end if;

    delete from public.workout_sets
    where workout_id = p_workout_id and user_id = v_user_id;
  end if;

  for v_set in select * from jsonb_array_elements(p_sets)
  loop
    v_order := v_order + 1;
    insert into public.workout_sets (
      user_id,
      workout_id,
      exercise_id,
      set_order,
      reps,
      weight_kg,
      duration_seconds
    )
    values (
      v_user_id,
      v_workout.id,
      (v_set ->> 'exercise_id')::uuid,
      v_order,
      (v_set ->> 'reps')::integer,
      (v_set ->> 'weight_kg')::numeric,
      (v_set ->> 'duration_seconds')::integer
    );
  end loop;

  select coalesce(jsonb_agg(to_jsonb(s) order by s.set_order), '[]'::jsonb)
  into v_sets
  from public.workout_sets s
  where s.workout_id = v_workout.id and s.user_id = v_user_id;

  return jsonb_build_object('workout', to_jsonb(v_workout), 'sets', v_sets);
end;
$$;

grant execute on function public.save_workout_with_sets(
  uuid, integer, text, text, timestamptz, jsonb
) to authenticated;

notify pgrst, 'reload schema';
