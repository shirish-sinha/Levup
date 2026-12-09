-- Levup Milestone 5a (Part 1): Add optional task size (small | medium | large)
-- Existing tasks default to 'small'.

alter table public.tasks
  add column if not exists size text not null default 'small'
  check (size in ('small', 'medium', 'large'));

notify pgrst, 'reload schema';
