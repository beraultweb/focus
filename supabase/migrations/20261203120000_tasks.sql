-- Tasks: one row per task, owned by one user.
-- Rows are written by the app's sync engine (upsert) and resolved with last-write-wins
-- on client_updated_at, the time the change was made on the device.

create table public.tasks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (length(title) between 1 and 500),
  note text,
  date date,                                  -- local day; null = inbox
  time time,                                  -- planned time of day, optional
  deadline_at timestamptz,
  needs_prep boolean not null default false,  -- "À préparer la veille"
  is_priority boolean not null default false,
  estimate_min int check (estimate_min is null or estimate_min > 0),
  status text not null default 'open' check (status in ('open', 'done', 'dropped')),
  done_at timestamptz,
  position double precision not null default 0,
  recurrence jsonb,
  template_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null,
  deleted_at timestamptz
);

create index tasks_user_updated_idx on public.tasks (user_id, updated_at);

-- Last-write-wins: ignore a write older than what is stored; stamp updated_at on every accepted write.
create function public.tasks_lww() returns trigger
  language plpgsql
  as $$
begin
  if tg_op = 'UPDATE' and new.client_updated_at < old.client_updated_at then
    return old;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

create trigger tasks_lww
  before insert or update on public.tasks
  for each row execute function public.tasks_lww();

-- Row level security: each user sees and changes only their own rows.
alter table public.tasks enable row level security;

create policy "tasks: select own" on public.tasks
  for select to authenticated using (user_id = auth.uid());
create policy "tasks: insert own" on public.tasks
  for insert to authenticated with check (user_id = auth.uid());
create policy "tasks: update own" on public.tasks
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "tasks: delete own" on public.tasks
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.tasks to authenticated;

-- Live updates to the other devices.
alter publication supabase_realtime add table public.tasks;
