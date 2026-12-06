-- Focus sessions (synced like the other tables), the focus settings, and the computers whose
-- Chrome extension may read the current session (online only, never synced).

create table public.focus_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_ids uuid[] not null check (cardinality(task_ids) >= 1),
  planned_min int not null check (planned_min between 5 and 180),
  break_min int not null check (break_min between 0 and 30),
  started_at timestamptz not null,
  -- Planned end of the focus time, pushed back by each pause when it ends.
  ends_at timestamptz not null,
  paused_at timestamptz,
  focus_s int not null default 0 check (focus_s >= 0),
  status text not null check (status in ('running', 'paused', 'done', 'stopped')),
  outcome_note text check (char_length(outcome_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null,
  deleted_at timestamptz
);

create index focus_sessions_user_updated_idx on public.focus_sessions (user_id, updated_at);
create index focus_sessions_user_started_idx on public.focus_sessions (user_id, started_at);

create trigger focus_sessions_lww before insert or update on public.focus_sessions
  for each row execute function public.lww();

alter table public.focus_sessions enable row level security;

create policy "focus_sessions: select own" on public.focus_sessions
  for select to authenticated using (user_id = auth.uid());
create policy "focus_sessions: insert own" on public.focus_sessions
  for insert to authenticated with check (user_id = auth.uid());
create policy "focus_sessions: update own" on public.focus_sessions
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "focus_sessions: delete own" on public.focus_sessions
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.focus_sessions to authenticated;
grant select on public.focus_sessions to service_role;

alter publication supabase_realtime add table public.focus_sessions;

-- Focus settings, on the synced settings row.
alter table public.settings
  add column blocked_sites text[] not null default array[
    'youtube.com', 'instagram.com', 'tiktok.com', 'x.com', 'twitter.com', 'reddit.com',
    'facebook.com', 'netflix.com', 'twitch.tv'
  ],
  add column ios_shortcut_name text not null default 'Focus'
    check (char_length(ios_shortcut_name) between 1 and 60),
  add column custom_focus_min int not null default 40 check (custom_focus_min between 5 and 180),
  add column custom_break_min int not null default 8 check (custom_break_min between 0 and 30);

-- One row per linked computer. Only the SHA-256 of its token is kept. Not synced: a stale
-- device could otherwise erase a link when it saves the whole settings row.
create table public.extension_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  token_hash text not null unique,
  label text not null check (char_length(label) between 1 and 40),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

alter table public.extension_tokens enable row level security;

create policy "extension_tokens: select own" on public.extension_tokens
  for select to authenticated using (user_id = auth.uid());
create policy "extension_tokens: insert own" on public.extension_tokens
  for insert to authenticated with check (user_id = auth.uid());
create policy "extension_tokens: delete own" on public.extension_tokens
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, delete on public.extension_tokens to authenticated;
-- focus-status finds the user by the hash and notes when the computer last asked.
grant select on public.extension_tokens to service_role;
grant update (last_seen_at) on public.extension_tokens to service_role;
