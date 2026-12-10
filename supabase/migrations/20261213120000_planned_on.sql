-- Phase 6.2: the first day a task was planned for, so the coach can tell how long it has been
-- dragging. Not a user's edit: client_updated_at is left alone, so a change still waiting on a
-- device is not beaten by this migration (the lww trigger still bumps updated_at for the pull).
-- The cutoff is a fixed day, the same as the app's Dexie upgrade, so both agree whenever each runs.
alter table public.tasks add column planned_on date;

update public.tasks set planned_on = case
    when date >= date '2026-12-10' then date
    else least(date, (created_at at time zone 'Europe/Paris')::date)
  end
  where date is not null;
