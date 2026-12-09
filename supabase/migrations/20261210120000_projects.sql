-- Projects: an ordered list of tasks written in advance (synced like the other tables), and
-- the two task columns that put a task in a project, at its place in the list.

create table public.projects (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  -- The day the project should be finished by, if any.
  target_date date,
  position double precision not null default 0,
  status text not null default 'active' check (status in ('active', 'done', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null,
  deleted_at timestamptz
);

create index projects_user_updated_idx on public.projects (user_id, updated_at);

create trigger projects_lww before insert or update on public.projects
  for each row execute function public.lww();

alter table public.projects enable row level security;

create policy "projects: select own" on public.projects
  for select to authenticated using (user_id = auth.uid());
create policy "projects: insert own" on public.projects
  for insert to authenticated with check (user_id = auth.uid());
create policy "projects: update own" on public.projects
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "projects: delete own" on public.projects
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.projects to authenticated;

alter publication supabase_realtime add table public.projects;

-- A task without a day but in a project waits in the project's list, not in « À trier ».
alter table public.tasks
  add column project_id uuid references public.projects (id) on delete set null,
  add column project_position double precision;

create index tasks_project_idx on public.tasks (project_id);
