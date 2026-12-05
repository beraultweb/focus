-- Reminders: the user's settings (synced like the other tables), the push subscriptions of
-- their iPhone, and the log of reminders already sent (written only by the Edge Function).

-- One row per user. The app derives the id from the user id, so two devices create the same row.
create table public.settings (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  timezone text not null default 'Europe/Paris',
  insistence text not null default 'normal' check (insistence in ('gentle', 'normal', 'kick')),
  morning_time time not null default '08:00',
  afternoon_time time not null default '13:30',
  late_afternoon_time time not null default '17:30',
  prep_time time not null default '18:00',
  review_time time not null default '21:00',
  quiet_start time not null default '22:00',
  quiet_end time not null default '07:30',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null,
  deleted_at timestamptz,
  unique (user_id)
);

create index settings_user_updated_idx on public.settings (user_id, updated_at);

create trigger settings_lww before insert or update on public.settings
  for each row execute function public.lww();

alter table public.settings enable row level security;

create policy "settings: select own" on public.settings
  for select to authenticated using (user_id = auth.uid());
create policy "settings: insert own" on public.settings
  for insert to authenticated with check (user_id = auth.uid());
create policy "settings: update own" on public.settings
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "settings: delete own" on public.settings
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.settings to authenticated;

-- Where to send Web Push. Saved online directly (subscribing needs the network anyway).
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  device_label text,
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions: select own" on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
create policy "push_subscriptions: insert own" on public.push_subscriptions
  for insert to authenticated with check (user_id = auth.uid());
create policy "push_subscriptions: update own" on public.push_subscriptions
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "push_subscriptions: delete own" on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- One row per reminder sent. The key (kind:id:day:step) is unique per user: a reminder is
-- claimed here before it is sent, so two runs can never send it twice.
create table public.reminder_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  task_id uuid,
  habit_id uuid,
  routine_id uuid,
  step text not null,
  sent_at timestamptz not null default now(),
  unique (user_id, key)
);

create index reminder_log_sent_idx on public.reminder_log (sent_at);

alter table public.reminder_log enable row level security;

create policy "reminder_log: select own" on public.reminder_log
  for select to authenticated using (user_id = auth.uid());

-- Read-only for the app, whatever the project's default privileges; the function writes with
-- the service key, which bypasses row level security.
revoke all on public.reminder_log from authenticated, anon;
grant select on public.reminder_log to authenticated;

alter publication supabase_realtime add table public.settings;
