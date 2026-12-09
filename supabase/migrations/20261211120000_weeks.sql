-- The week review: the week a task was picked for, and one row per reviewed week (synced like
-- the other tables).

-- The Monday of the week the task was picked for, when it has no day yet.
alter table public.tasks add column week_of date;

create table public.week_reviews (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The Monday of the reviewed week.
  week_of date not null,
  validated_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null,
  deleted_at timestamptz,
  unique (user_id, week_of)
);

create index week_reviews_user_updated_idx on public.week_reviews (user_id, updated_at);

create trigger week_reviews_lww before insert or update on public.week_reviews
  for each row execute function public.lww();

alter table public.week_reviews enable row level security;

create policy "week_reviews: select own" on public.week_reviews
  for select to authenticated using (user_id = auth.uid());
create policy "week_reviews: insert own" on public.week_reviews
  for insert to authenticated with check (user_id = auth.uid());
create policy "week_reviews: update own" on public.week_reviews
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "week_reviews: delete own" on public.week_reviews
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.week_reviews to authenticated;

alter publication supabase_realtime add table public.week_reviews;
