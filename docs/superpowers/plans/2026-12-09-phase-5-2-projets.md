# Phase 5.2 — Projets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Evan writes each project's tasks in advance, sees what is done, what is left and the focus time spent, and the evening review offers each project's next tasks for tomorrow.

**Architecture:** A new synced table `projects` and two task columns (`project_id`, `project_position`) follow the existing local-first pattern: Dexie table + outbox, Supabase table with `lww()` trigger and RLS, mapped in `src/sync/tables.ts`. Pure rules (progress, focus share, next tasks) live in `src/lib/projects.ts`; writes in `src/data/projects.ts`. The Boîte tab becomes Projets (« À trier » on top, then the projects), a project opens as a page inside that tab, and the one-screen review's next-day part (`PlanNext`) gains « Prochaines de tes projets » and a project coach line.

**Tech Stack:** React 19, TypeScript, Dexie 4 (`useLiveQuery`), Supabase Postgres (PGlite tests), Vitest + Testing Library, Encre UI.

**Spec:** `docs/superpowers/specs/2026-12-07-phase-5-bilan-design.md` §6 (with §3 constraints), adapted to `docs/superpowers/specs/2026-12-09-bilan-simple-design.md` (the review is one screen; §6.4's « Planifier demain » means `PlanNext`).

## Global Constraints

- French UI, tutoiement, no emoji. Exact copy: tab « Projets »; « À trier »; « Projets »; « Nouveau projet »; « Prochaines »; « Prévues »; « Fait »; « Récurrentes »; « Prochaines de tes projets »; « Terminer »; « Archiver »; « Remettre dans À trier »; « Abandonner »; « Rouvrir »; field « Projet » with option « Aucun »; « restantes »; « avant le <jour> ».
- Local-first: every synced table has the common columns (`id, user_id, created_at, updated_at, client_updated_at, deleted_at`), the `lww()` trigger, RLS « own rows », grants to `authenticated`, and is in `supabase_realtime`.
- `projects.status` ∈ `active | done | archived`. `projects.target_date` nullable date. `projects.position` double precision.
- « À trier » = no date **and** no live project (a project that is missing or soft-deleted counts as none).
- Progress = done / (done + open) over the project's tasks, dropped and deleted left out, **templates and occurrences left out** (`recurrence !== null || templateId !== null`).
- Focus time of a project: each session's focus seconds (`focusDoneS`) split equally between its `taskIds`; a task's share goes to its project; templates' occurrences count.
- Review: for each active project, its first **2** undated open tasks (by `projectPosition`), each with a button « Demain » (« Aujourd'hui » in a late review).
- Closing (done or archived) a project with open tasks asks first: « Remettre dans À trier » or « Abandonner ». Nothing disappears without a decision.
- Production commands (`db push`, `functions deploy`) are never run by the executor: they need Evan's explicit yes.
- `npm test`, `npm run lint`, `npm run typecheck`, `npx prettier --check .` green; the test run must show no « Errors » line.

## Review Focus

1. A task whose project was deleted or is unknown on this device (synced before its project) must show in « À trier », not vanish — pinned in Task 3.
2. A repeating task in a project: its occurrences inherit the project, but neither the template nor occurrences move the progress bar or show in « Prochaines »; they show under « Récurrentes » — pinned in Tasks 3 and 5.
3. A focus session on two tasks of two projects gives each project half its minutes; a session on a task without project gives nothing — pinned in Task 3.
4. Reordering: « monter » on the first and « descendre » on the last do nothing; a new task goes last; a task moved into a project goes last — pinned in Task 3.
5. A task pushed to the server before its project row (offline creation) must not be refused: `projects` is pushed before `tasks` (`TABLE_ORDER`) — pinned in Task 2.

---

### Task 1: Server schema

**Files:** Create `supabase/migrations/20261210120000_projects.sql`; Create `supabase/tests/projects.test.ts` (PGlite, `// @vitest-environment node`, helpers `freshDb`, `asUser`, `A`, `B` from `./helpers`).

**Interfaces — Produces:** table `public.projects (id uuid pk, user_id, name text not null check (length(name) between 1 and 200), target_date date, position double precision not null default 0, status text not null default 'active' check (status in ('active','done','archived')), created_at, updated_at, client_updated_at, deleted_at)`; `tasks.project_id uuid references public.projects (id) on delete set null`; `tasks.project_position double precision`.

- [ ] Tests: projects are private to their owner (B sees 0 rows, updates 0); the newer write wins (`client_updated_at` older update is ignored, like `day_reviews`); a status outside the three values fails with `23514`; a task can point to its project and `project_position` is kept; hard-deleting a project sets its tasks' `project_id` to null.
- [ ] Run `npx vitest run supabase/tests/projects.test.ts` → FAIL (no table).
- [ ] Write the migration modelled on `20261208120000_day_reviews.sql` (index `(user_id, updated_at)`, `lww` trigger, 4 RLS policies, grants, realtime) plus the two `alter table public.tasks` columns and an index on `tasks (project_id)`.
- [ ] Run the test → PASS; run `npx vitest run supabase/tests` → PASS. Commit `feat: projects table and task project columns`.

### Task 2: Local model and sync

**Files:** Modify `src/data/types.ts`, `src/data/db.ts`, `src/sync/tables.ts`, `src/data/tasks.ts` (`createTask` defaults), `src/data/recurrence.ts` (nothing to change if it spreads the template: verify); Test `src/sync/sync.test.ts`, `src/data/tasks.test.ts`.

**Interfaces — Produces:**

- `type ProjectStatus = 'active' | 'done' | 'archived'`; `interface Project extends Synced { name: string; targetDate: string | null; position: number; status: ProjectStatus }`.
- `Task` gains `projectId: string | null; projectPosition: number | null`.
- `SyncedTable` gains `'projects'`; `db.projects` (Dexie **version 6**: `projects: 'id, position'`, `tasks` index adds `projectId`; upgrade sets `projectId = null, projectPosition = null` on old task rows).
- `TABLES.projects` with snake_case mapping; `TABLE_ORDER` puts `'projects'` before `'tasks'`.

- [ ] Tests: a project round-trips `toRow`/`fromRow` (`target_date` ↔ `targetDate`, `status`); a task round-trips `project_id`/`project_position`; `TABLE_ORDER.indexOf('projects') < TABLE_ORDER.indexOf('tasks')`; a task created without a project has `projectId: null, projectPosition: null`; an occurrence of a template with `projectId: 'p1'` has `projectId: 'p1'`.
- [ ] Run → FAIL; implement; run `npx vitest run src/sync src/data` → PASS. Commit `feat: projects in the local store and sync`.

### Task 3: Project rules and writes

**Files:** Create `src/lib/projects.ts`, `src/lib/projects.test.ts`, `src/data/projects.ts`, `src/data/projects.test.ts`; Modify `src/data/tasks.ts` (`createTask` input `projectId?: string | null`, `listInboxTasks`).

**Interfaces — Produces:**

- `src/lib/projects.ts` (pure):
  - `countsInProject(t: Task): boolean` — not deleted, not dropped, `recurrence === null && templateId === null`.
  - `projectProgress(tasks: Task[]): { done: number; open: number; percent: number | null }` — over `countsInProject` tasks; `percent` rounded, null when 0 tasks.
  - `nextTasks(tasks: Task[], n?: number): Task[]` — open, undated, `countsInProject`, by `projectPosition` then `position`; all when `n` omitted.
  - `projectFocusMinutes(projectId: string, tasks: Task[], sessions: FocusSession[], now: Date): number` — floor of the summed equal shares, in minutes.
- `src/data/projects.ts`:
  - `createProject(input: { name: string; targetDate: string | null }): Promise<Project>` (position = last + 1, status active).
  - `updateProject(id: string, patch: Partial<Pick<Project, 'name' | 'targetDate'>>): Promise<void>`.
  - `closeProject(id: string, status: 'done' | 'archived', openTasks: 'inbox' | 'drop'): Promise<void>` — open tasks of the project: `'inbox'` sets `projectId = null` (keeps their date), `'drop'` drops them; then sets the status.
  - `reopenProject(id: string): Promise<void>`.
  - `setTaskProject(taskId: string, projectId: string | null): Promise<void>` — `projectPosition` = last in that project, null when none.
  - `moveInProject(taskId: string, dir: -1 | 1): Promise<void>` — swaps `projectPosition` with the neighbour in `nextTasks`; no-op at the ends.
  - hooks `useProjects(): Project[] | undefined` (live, not deleted, by position), `useProject(id)`, `useProjectTasks(id): Task[] | undefined` (all non-deleted tasks of the project, templates included).
- `createTask({ ..., projectId })` sets `projectPosition` last in the project. `listInboxTasks` keeps tasks with no date and (`projectId === null` or project missing / deleted).

- [ ] Tests (lib): progress 2 done / 1 open / 1 dropped / 1 occurrence → `{ done: 2, open: 1, percent: 67 }`; empty → `percent: null`; `nextTasks` order and `n = 2`; a session of 50 min on tasks of projects P and Q gives P 25; a session with a task without project gives P nothing from that share; a running session counts its seconds so far.
- [ ] Tests (data): `createTask` with a project puts it last; `moveInProject` up on the first and down on the last change nothing, otherwise swap; `setTaskProject` puts the task last and `null` clears `projectPosition`; `closeProject(..., 'inbox')` sends open tasks to « À trier » and leaves done ones; `'drop'` drops them; `listInboxTasks` leaves out a task of a live project but keeps one whose project is soft-deleted or absent.
- [ ] Run → FAIL; implement; run → PASS; full `npm test` (no « Errors »). Commit `feat: project rules and writes`.

### Task 4: The Projets tab

**Files:** Create `src/app/ProjectsScreen.tsx`, `src/app/ProjectSheet.tsx`, `src/app/projects.test.tsx`; Modify `src/app/Shell.tsx` (tab `'projects'`, label « Projets », icon `book`; open project id in Shell state; `AddTaskSheet` `initial` stays `'someday'` on this tab), `src/app/InboxScreen.tsx` (title « À trier », empty text « Rien à trier. Les tâches « Un jour » arrivent ici. »), `src/app/AddTaskSheet.tsx` (message « Ajoutée dans À trier. »), `src/app/later.test.tsx` (that copy).

**Interfaces — Consumes:** Task 3 hooks and writes. **Produces:** `ProjectsScreen({ onOpen, onOpenProject }: { onOpen: (t: Task) => void; onOpenProject: (id: string) => void })`; `ProjectSheet({ project?: Project; onClose })` (create when no project, edit otherwise, with « Terminer » / « Archiver » and the open-tasks question).

Layout (spec §6.2): row « À trier (n) » that unfolds the existing inbox list and the recurring templates; « Projets »: one row per active project with name, progress bar (`role="progressbar"`, label = project name), « 40 % · 12 restantes » and « · avant le 31 janvier » when it has a target date; button « Nouveau projet »; done and archived projects in a folded section « Terminés et archivés »; they open their page like the others, and their `ProjectSheet` offers « Rouvrir » (`reopenProject`) instead of « Terminer » / « Archiver ».

- [ ] Tests: the tab is named « Projets » and shows « À trier (1) » for a task without date or project; creating « Agence IA » with a target date lists it with « 0 restantes » and « avant le … »; a project with 1 done and 1 open shows 50 %; « Terminer » on a project with an open task asks, and « Remettre dans À trier » moves the task to « À trier » and folds the project; the « Un jour » add message says « Ajoutée dans À trier. ».
- [ ] Run → FAIL; implement; run → PASS. Commit `feat: the Projets tab`.

### Task 5: A project's page and the task's Projet field

**Files:** Create `src/app/ProjectScreen.tsx`, `src/app/projectPage.test.tsx`; Modify `src/app/TaskSheet.tsx` (field « Projet »: a `<select>` labelled « Projet », options « Aucun » + active projects, calls `setTaskProject`), `src/app/AddTaskSheet.tsx` (optional `projectId` prop passed to `createTask`; Shell passes the open project), `src/app/Shell.tsx` (back button « Projets » from the page).

**Interfaces — Consumes:** Task 3, `TaskList`, `QuickAdd`, `Section`. **Produces:** `ProjectScreen({ id, onOpen, onBack })`.

Content (spec §6.3): header with name, « avant le … » if set, progress bar, « Focus 1 h 20 » (`projectFocusMinutes`, `formatDuration`), button « Modifier » opening `ProjectSheet`; « Prochaines » (open undated, ordered) with per-row « Monter : <titre> » / « Descendre : <titre> » icon buttons and a `QuickAdd` « Ajouter au projet… » (no date, in the project, goes last); « Prévues » (open dated, by date, `TaskList` with `showDay`); « Fait » (done, most recent `doneAt` first, with their day); « Récurrentes » (templates of the project, folded).

- [ ] Tests: tasks land in the right sections; « Descendre » swaps two Prochaines; the quick add creates an undated task last in the project; a repeating task in the project shows only under « Récurrentes » and the bar does not move; the focus line shows half of a 50-minute session shared with another project's task (« Focus 25 min »); the task sheet's « Projet » field moves a task from « À trier » into the project.
- [ ] Run → FAIL; implement; run → PASS. Commit `feat: a project's page`.

### Task 6: Projects in the evening review

**Files:** Modify `src/app/PlanTomorrow.tsx` (`PlanNext`), `supabase/functions/_shared/reminders.ts` (`CoachSituation` gains `'projectIdle' | 'projectTarget'`), `supabase/functions/_shared/coach.ts` (catalogue entries; `coachText` params gain `left?: number; days?: number` for `{left}`, `{days}`), `supabase/functions/_shared/coach.test.ts`; Create `src/lib/projectCoach.ts` + test; Modify `src/app/review.test.tsx`; Docs: `README.md` « How it works » and its French section — rewrite the evening review line to the one-screen flow (it still describes deciding every task first) and add a « Projects » line; tick the step in « Roadmap ».

**Interfaces — Produces:** `projectCoach(projects: Project[], tasks: Task[], next: string, seed: string): string | null` — first active project (by position) with open counting tasks and none dated in `[next, next + 6]` → `projectIdle` with `{title}` = name; otherwise first active project with a target date and open tasks → `projectTarget` with `{title}`, `{left}` = open count, `{days}` = days from `next` to the target date; otherwise null.

Catalogue (Encre tone, at least 2 variants each, exact first variants): `projectIdle`: « {title} : rien de prévu cette semaine. On met quelque chose demain ? »; `projectTarget`: « {title} : {left} tâches restantes, {days} jours. ».

UI: under the next-day list and before « Depuis À trier », section « Prochaines de tes projets » (open, shown only when one active project has undated tasks): per project a small heading with its name, then its first 2 `nextTasks` rows with a button « Demain » (« Aujourd'hui » late), `aria-label` « Prévoir demain : <titre> », calling `moveTask(id, next)`; the `projectCoach` line as a `CoachMessage` under it when not null.

- [ ] Tests: the review lists the first two undated tasks of « Agence IA » and not the third; « Prévoir demain : X » moves X to tomorrow and the next one appears; a done project is not offered; with no task dated in the 7 days the coach says the `projectIdle` text; with one dated, a target date gives `projectTarget` with the right numbers; every catalogue variant of the two situations uses only its placeholders.
- [ ] Run → FAIL; implement; run → PASS; full suite, lint, typecheck, prettier. Commit `feat: projects in the evening review`.
- [ ] Production (only after Evan's explicit yes): `npx supabase db push --remote` from `~/Documents/Claude/App`. No function deploy is needed (the reminder function does not read projects).
