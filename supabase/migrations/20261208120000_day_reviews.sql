-- Evening review: one row per reviewed day (synced like the other tables), and how many
-- times each task was pushed to a later day.

create table public.day_reviews (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The day being reviewed (a review day ends at 4 h the next morning).
  date date not null,
  validated_at timestamptz not null,
  -- When tomorrow was planned after the review, if it was.
  planned_at timestamptz,
  -- What the day looked like at validation: done, total, focus minutes, decisions.
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null,
  deleted_at timestamptz,
  unique (user_id, date)
);

create index day_reviews_user_updated_idx on public.day_reviews (user_id, updated_at);

-- A validated review is never rewritten: when a second device validates the same day (same
-- id, synced later), the first validation and summary stay, and a plan already made stays.
-- Runs before day_reviews_lww (triggers fire in name order).
create function public.day_reviews_keep_first() returns trigger
  language plpgsql
  security invoker
  set search_path = ''
  as $$
begin
  if old.deleted_at is null and new.deleted_at is null then
    new.validated_at := old.validated_at;
    new.summary := old.summary;
    new.planned_at := coalesce(old.planned_at, new.planned_at);
  end if;
  return new;
end;
$$;

create trigger day_reviews_keep_first before update on public.day_reviews
  for each row execute function public.day_reviews_keep_first();

create trigger day_reviews_lww before insert or update on public.day_reviews
  for each row execute function public.lww();

alter table public.day_reviews enable row level security;

create policy "day_reviews: select own" on public.day_reviews
  for select to authenticated using (user_id = auth.uid());
create policy "day_reviews: insert own" on public.day_reviews
  for insert to authenticated with check (user_id = auth.uid());
create policy "day_reviews: update own" on public.day_reviews
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "day_reviews: delete own" on public.day_reviews
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.day_reviews to authenticated;
-- The reminder cron skips the evening notification once the day is reviewed.
grant select on public.day_reviews to service_role;

alter publication supabase_realtime add table public.day_reviews;

alter table public.tasks
  add column postponed_count int not null default 0 check (postponed_count >= 0);
