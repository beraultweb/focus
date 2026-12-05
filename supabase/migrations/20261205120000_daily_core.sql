-- Daily core: routines, habits, habit logs, and the three-priority rule.
-- Same conventions as public.tasks: client-generated ids, soft delete, last-write-wins on
-- client_updated_at, row level security per user, live updates through Realtime.

-- One last-write-wins trigger function for every synced table (replaces public.tasks_lww).
create function public.lww() returns trigger
  language plpgsql
  security invoker
  set search_path = ''
  as $$
begin
  if tg_op = 'UPDATE' and new.client_updated_at < old.client_updated_at then
    return old;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger tasks_lww on public.tasks;
create trigger tasks_lww
  before insert or update on public.tasks
  for each row execute function public.lww();
drop function public.tasks_lww();

create table public.routines (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 100),
  reminder_time time,
  position double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null,
  deleted_at timestamptz
);

create table public.habits (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 100),
  icon text,
  days int[] not null default '{}' check (days <@ '{1,2,3,4,5,6,7}'), -- ISO weekdays; empty = every day
  reminder_time time,
  routine_id uuid references public.routines (id) on delete set null,
  position double precision not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null,
  deleted_at timestamptz
);

-- One row per habit and day. The app derives the id from (habit, day), so two devices
-- checking the same habit offline write the same row. Unchecking sets deleted_at.
create table public.habit_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null,
  deleted_at timestamptz,
  unique (habit_id, date)
);

create index routines_user_updated_idx on public.routines (user_id, updated_at);
create index habits_user_updated_idx on public.habits (user_id, updated_at);
create index habit_logs_user_updated_idx on public.habit_logs (user_id, updated_at);

create trigger routines_lww before insert or update on public.routines
  for each row execute function public.lww();
create trigger habits_lww before insert or update on public.habits
  for each row execute function public.lww();
create trigger habit_logs_lww before insert or update on public.habit_logs
  for each row execute function public.lww();

-- Row level security: each user sees and changes only their own rows.
alter table public.routines enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;

create policy "routines: select own" on public.routines
  for select to authenticated using (user_id = auth.uid());
create policy "routines: insert own" on public.routines
  for insert to authenticated with check (user_id = auth.uid());
create policy "routines: update own" on public.routines
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "routines: delete own" on public.routines
  for delete to authenticated using (user_id = auth.uid());

create policy "habits: select own" on public.habits
  for select to authenticated using (user_id = auth.uid());
create policy "habits: insert own" on public.habits
  for insert to authenticated with check (user_id = auth.uid());
create policy "habits: update own" on public.habits
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "habits: delete own" on public.habits
  for delete to authenticated using (user_id = auth.uid());

create policy "habit_logs: select own" on public.habit_logs
  for select to authenticated using (user_id = auth.uid());
create policy "habit_logs: insert own" on public.habit_logs
  for insert to authenticated with check (user_id = auth.uid());
create policy "habit_logs: update own" on public.habit_logs
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "habit_logs: delete own" on public.habit_logs
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.routines, public.habits, public.habit_logs
  to authenticated;

-- Safety net for the three-priority rule (the app refuses a fourth first): a fourth open
-- priority on the same day is refused as a check violation, so the client sets it aside.
create function public.tasks_priority_limit() returns trigger
  language plpgsql
  security invoker
  set search_path = ''
  as $$
begin
  if new.is_priority and new.status = 'open' and new.deleted_at is null and new.date is not null
     and (select count(*) from public.tasks t
          where t.user_id = new.user_id and t.date = new.date and t.id <> new.id
            and t.is_priority and t.status = 'open' and t.deleted_at is null) >= 3 then
    raise exception 'Trois priorités maximum par jour' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- Fires after tasks_lww (triggers run in name order), so it checks the row that will be stored.
create trigger tasks_priority_limit
  before insert or update on public.tasks
  for each row execute function public.tasks_priority_limit();

alter publication supabase_realtime add table public.routines, public.habits, public.habit_logs;
