# Focus — Phase 2 (Cœur quotidien) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Evan can live his day in Focus without Structured: a complete Today screen (3 priorities, tasks grouped by time of day, habits by routine, progress bar, "À venir", overdue tasks), task details (time, deadline, "à préparer la veille", estimate, recurrence), recurring tasks, habits and routines with streaks, and a settings sheet with sign-out.

**Architecture:** Same local-first design as phase 1. Three new synced tables (`routines`, `habits`, `habit_logs`) join `tasks`. The sync engine becomes table-generic through a registry (`src/sync/tables.ts`), so every later table is one registry entry. Rows that two offline devices may both create (recurring occurrences, habit logs) get a **deterministic UUID v5 id**, so they merge instead of duplicating. Postgres keeps last-write-wins and adds a safety net for the 3-priority rule.

**Tech Stack:** As phase 1, plus `uuid` 14 (v5 ids). No other new dependency.

**Spec:** `docs/superpowers/specs/2026-12-03-app-focus-design.md` (§5.3 data model, §5.5 screens, §6 phase 2).

## Global Constraints

- Everything in the phase 1 plan's Global Constraints still applies (French UI with tutoiement, « 14 h », « 42 % », no emoji; English code and Conventional Commits with the `Co-Authored-By` line; no secrets; RLS `user_id = auth.uid()` on every table; inputs ≥ 16 px, targets ≥ 44 px; check or add in ≤ 2 taps; one `primary` Button per view; accent only for what demands action).
- Every synced table: client-generated `id uuid`, `user_id default auth.uid()`, `updated_at` (server), `client_updated_at` (device), `deleted_at` (soft delete), last-write-wins trigger, added to `supabase_realtime`.
- At most 3 priorities per day: the app refuses a 4th with a coach message; Postgres refuses a 4th **open** priority for the same user and date (error class 23, so the client sets the row aside instead of retrying).
- Day percentage = (today's dated tasks done + today's scheduled habits done) / (today's dated tasks not dropped + today's scheduled habits). Inbox and "À venir" never count.
- No task is postponed silently: an open task dated before today stays visible until Evan decides.
- Day boundaries are the device's local date (`localDate`, `useToday`); ISO weekdays 1 = lundi … 7 = dimanche.
- Git: one branch per task, stacked on the previous one; one PR per task; Evan merges from the last PR down to the first (as in phase 1), then deletes the branches. At the start: a GitHub milestone "Phase 2 — Cœur quotidien" and one issue for the phase; every PR says `Part of #<issue>`; the last one says `Closes #<issue>`. Release `v0.2.0` at the end.

## Review Focus

1. **Recurring occurrence generated on a second device** must never overwrite an occurrence already checked on the first: generated rows carry `client_updated_at = 1970-01-01T00:00:00.000Z`, so any real edit wins on the server and locally. → Task 4 test `a generated occurrence never overwrites an edited one`.
2. **Same habit checked on two devices offline the same day** must give one log, not two rows or a refused row. → Task 7 test `toggleHabitLog uses one id per habit and day`.
3. **A 4th priority arriving from another device** (each device had 2 offline) is refused by Postgres and set aside, without blocking the sync. → Task 1 test `a fourth open priority on the same day is refused`, Task 3 test `setPriority refuses a fourth priority`.
4. **Deadline labels around midnight and the daylight-saving change** use local time: 28 March 2027 in Paris has 23 hours. → Task 3 test `deadline label and level use local time across DST`.
5. **Overdue tasks** (open, dated before today) appear on Today with Reporter / Replanifier / Abandonner, never vanish. → Task 5 test `an open task from yesterday waits on Today`.

---

### Task 1: Schema for habits, routines and the priority rule

**Files:**

- Create: `supabase/migrations/20261205120000_daily_core.sql`, `supabase/tests/daily_core.test.ts`

**Interfaces:**

- Produces tables (snake_case, all with the common columns of Global Constraints):
  - `routines(name text 1..100, reminder_time time, position double precision)`
  - `habits(name text 1..100, icon text, days int[] not null default '{}' check (days <@ '{1,2,3,4,5,6,7}'), reminder_time time, routine_id uuid references routines on delete set null, position double precision, archived boolean not null default false)`
  - `habit_logs(habit_id uuid not null references habits on delete cascade, date date not null, unique (habit_id, date))`
- Produces `public.lww()`: one generic last-write-wins trigger function, `security invoker`, `set search_path = ''` (fixes phase 1 minor #7). Re-point `tasks_lww` to it and drop `public.tasks_lww()`.
- Produces trigger `tasks_priority_limit` (before insert or update on `tasks`; fires after `tasks_lww` by name order): when the new row is `is_priority and status = 'open' and deleted_at is null and date is not null`, and 3 other such rows exist for the same `user_id` and `date`, `raise exception 'Trois priorités maximum par jour' using errcode = 'check_violation'`.

- [ ] **Step 1: Write the failing tests** in `supabase/tests/daily_core.test.ts`, reusing the `freshDb()` pattern of `tasks.test.ts`:
  - `routines, habits and habit_logs keep the newer write` (same LWW cases as tasks, one per table)
  - `each user only sees their own habits` (RLS, as in `tasks.test.ts`)
  - `a habit cannot be logged twice on the same day` (second insert with another id → error code `23505`)
  - `a fourth open priority on the same day is refused` (3 inserts ok; 4th → code `23514`; a done or deleted 4th is accepted; a 4th on another date is accepted)
  - `tasks last-write-wins still works through the shared trigger`
- [ ] **Step 2:** `npx vitest run supabase/tests` → the new tests FAIL (tables missing).
- [ ] **Step 3:** Write the migration: tables, indexes `(user_id, updated_at)`, 4 RLS policies per table, grants to `authenticated`, triggers, `alter publication supabase_realtime add table …` for the three tables.
- [ ] **Step 4:** `npx vitest run supabase/tests` → PASS; `npm test` → all green.
- [ ] **Step 5:** Commit `feat: add habits, routines and the three-priority rule to the schema`. PR. **[Evan]** after merge: `npx supabase db push --remote`.

### Task 2: Table-generic sync

**Files:**

- Modify: `src/data/types.ts`, `src/data/db.ts`, `src/sync/backend.ts`, `src/sync/apply.ts`, `src/sync/pull.ts`, `src/sync/push.ts`, `src/sync/engine.ts`, `src/sync/useSyncStatus.ts`, `src/data/tasks.ts`, `src/sync/sync.test.ts`
- Create: `src/sync/tables.ts`, `src/data/write.ts`
- Rename: `src/sync/mapping.ts` → keep `toRow`/`fromRow` for tasks inside `tables.ts`

**Interfaces:**

- Consumes: Task 1 tables.
- Produces in `types.ts`: `type SyncedTable = 'tasks' | 'routines' | 'habits' | 'habit_logs'`; `interface Synced { id: string; userId: string | null; createdAt: string; updatedAt: string | null; clientUpdatedAt: string; deletedAt: string | null }`; `Routine extends Synced { name; reminderTime: string | null; position: number }`; `Habit extends Synced { name; icon: string | null; days: number[]; reminderTime: string | null; routineId: string | null; position: number; archived: boolean }`; `HabitLog extends Synced { habitId: string; date: string }`; `OutboxEntry.table: SyncedTable`.
- Produces in `db.ts`: Dexie `version(2)` adding `routines: 'id, position'`, `habits: 'id, routineId, position'`, `habitLogs: 'id, habitId, date, [habitId+date]'`; the upgrade copies meta `lastPulledAt` to `lastPulledAt:tasks`.
- Produces in `tables.ts`: `TABLES: Record<SyncedTable, { local: Table; toRow(row, userId): Record<string, unknown>; fromRow(r): Synced }>` (Dexie `habitLogs` ↔ server `habit_logs`).
- Produces in `write.ts`: `saveRow(table: SyncedTable, row: Synced): Promise<void>` (row + outbox in one transaction, then `localWrites` event) and `patchRow<T extends Synced>(table, id, change: (r: T) => Partial<T>): Promise<void>` (stamps `clientUpdatedAt`). `tasks.ts` uses them instead of its private `save`/`update`.
- Produces `SyncBackend` (replaces the task-only methods): `upsert(table, rows)`, `fetchSince(table, since)`, `subscribe(userId, onRow: (table, row) => void)` (one channel, one `.on` per table); `applyRemote(table, rows)`; pull keeps a cursor per table and reads from `cursor − 5 s` (fixes minor #6); `applyRemote` skips a row whose `updated_at` equals the local `updatedAt` (fixes minor #9); `useSyncStatus().pending` counts distinct `table:rowId` (fixes minor #10).

- [ ] **Step 1: Write the failing tests** (adapt the in-memory fake backend in `sync.test.ts` to the table-generic interface; keep every phase 1 test passing under its current name):
  - `a habit log written offline reaches the server with its table`
  - `pull keeps one cursor per table`
  - `pull re-reads 5 seconds before the cursor and applies nothing twice`
  - `the pending badge counts each changed row once`
  - `upgrading from version 1 keeps the tasks cursor`
- [ ] **Step 2:** `npx vitest run src/sync src/data` → FAIL.
- [ ] **Step 3:** Implement; `pushOutbox` groups entries by table and keeps the per-row fallback for refused rows.
- [ ] **Step 4:** `npm test && npm run lint && npm run typecheck` → green.
- [ ] **Step 5:** Commit `refactor: make sync table-generic for habits and routines`. PR.

### Task 3: Task details, deadlines and the 3-priority rule (data)

**Files:**

- Modify: `src/data/tasks.ts`, `src/lib/format.ts`
- Create: `src/lib/deadline.ts`, `src/data/tasks.details.test.ts`, `src/lib/deadline.test.ts`

**Interfaces:**

- Produces in `tasks.ts`:
  - `createTask(input: { title: string; date: string | null; time?: string | null; isPriority?: boolean }): Promise<Task>` — when the day already has 3 priorities, the task is created **without** the star (callers compare `task.isPriority` with what they asked to show the coach message); the return type stays as in phase 1.
  - `updateTask(id: string, patch: Partial<Pick<Task, 'title' | 'note' | 'date' | 'time' | 'deadlineAt' | 'needsPrep' | 'estimateMin' | 'recurrence'>>): Promise<void>` — setting `deadlineAt` while `date` is null sets `date` to the deadline's local day (spec §5.3).
  - `setPriority(id: string, on: boolean): Promise<'ok' | 'limit'>`
  - `dropTask(id)`, `moveTask(id, date: string | null)`
  - `PRIORITY_MAX = 3`; the limit counts the day's priorities that are not deleted and not dropped (open **and** done, so the three cards stay three).
  - Queries: `listOverdueTasks(today)` (open, not deleted, `date < today`), `listUpcomingTasks(today)` (open, not deleted, deadline within the next 7 days, `date` ≠ today).
- Produces in `deadline.ts`: `deadlineLevel(deadlineAt: string, now: Date): DeadlineLevel` — `late` once passed, `now` ≤ 1 h left, `soon` ≤ 3 h left, else `calm` (aligned with reminder steps 2 and 3 of §5.6); `formatDeadline(deadlineAt: string, today: string): string` — « avant 14 h » (same day), « demain avant 14 h », « jeu. avant 9 h 30 » (within 6 days), « 12 déc. » (later), « en retard » prefix never (the tag colour says it).

- [ ] **Step 1: Write the failing tests:**
  - `setPriority refuses a fourth priority` (3 → `'ok'`, 4th → `'limit'`, a done priority still counts, a dropped one frees the slot)
  - `a deadline on an inbox task plans it for that day`
  - `overdue lists open tasks before today only`
  - `upcoming lists deadlines in the next 7 days not planned today`
  - `deadline label and level use local time across DST` (TZ Europe/Paris; deadline 2027-03-28 14:00 seen at 2027-03-28 11:30 → `soon`, « avant 14 h »; seen on 2027-03-27 → « demain avant 14 h »)
- [ ] **Step 2:** `npx vitest run src/data src/lib` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → green.
- [ ] **Step 5:** Commit `feat: add task details, deadlines and the three-priority rule`. PR.

### Task 4: Recurring tasks

**Files:**

- Create: `src/data/recurrence.ts`, `src/data/recurrence.test.ts`
- Modify: `src/data/tasks.ts` (`listInboxTasks` excludes templates; add `listTemplates()`)

**Interfaces:**

- Produces:
  - `occursOn(rec: Recurrence, date: string, anchor: string): boolean` — `daily` every `interval ?? 1` days from `anchor`; `weekly` on `days` (ISO, default = anchor's weekday) every `interval ?? 1` weeks counted from the anchor's week.
  - `occurrenceId(templateId: string, date: string): string` — `uuidv5(`${templateId}:${date}`, FOCUS_NAMESPACE)`, with `FOCUS_NAMESPACE` a fixed UUID constant in the file.
  - `ensureOccurrences(date: string): Promise<number>` — for every template (`recurrence` set, `date` null, not deleted) that occurs on `date` and whose occurrence id does not exist locally, saves a task copying `title`, `note`, `time`, `estimateMin`, `needsPrep` with `date`, `templateId`, `isPriority: false`, `recurrence: null` and `clientUpdatedAt: '1970-01-01T00:00:00.000Z'`. Returns how many it created.
  - A template's anchor is the local date of its `createdAt`.

- [ ] **Step 1: Write the failing tests:**
  - `daily, every-2-days and weekly-on-weekdays rules` (table of dates)
  - `ensureOccurrences creates each day's occurrence once`
  - `a generated occurrence never overwrites an edited one` (occurrence checked locally, then `applyRemote` of the same id generated elsewhere with the epoch `client_updated_at` → stays done)
  - `a deleted template stops producing occurrences`
  - `templates are not listed in the inbox`
- [ ] **Step 2:** `npx vitest run src/data` → FAIL.
- [ ] **Step 3:** `npm install uuid`; implement.
- [ ] **Step 4:** `npm test` → green.
- [ ] **Step 5:** Commit `feat: add recurring tasks with deterministic occurrences`. PR.

### Task 5: Complete Today screen

**Files:**

- Modify: `src/app/TodayScreen.tsx`, `src/app/TaskList.tsx`, `src/app/Shell.tsx`, `src/ui/app.css`
- Create: `src/app/PrioritiesBlock.tsx`, `src/app/PickPrioritySheet.tsx`, `src/app/OverdueBlock.tsx`, `src/app/UpcomingBlock.tsx`, `src/lib/progress.ts`, `src/app/today2.test.tsx`

**Interfaces:**

- Consumes: Task 3 queries and `setPriority`, Task 4 `ensureOccurrences`. Habits join Today in Task 8; until then the percentage counts tasks only.
- Produces: `dayProgress(tasks: Task[], habits: { done: boolean }[]): { done: number; total: number }` in `src/lib/progress.ts`; `groupByTimeOfDay(tasks: Task[]): Array<{ label: 'À tout moment' | 'Matin' | 'Après-midi' | 'Soir'; tasks: Task[] }>` — no time → À tout moment; < 12:00 Matin; < 18:00 Après-midi; else Soir; empty groups hidden.
- Screen order (spec §5.5): day header → `DayProgress` (`suffix` « % », hidden when total = 0) → **Pas encore fait** (`OverdueBlock`: `ReviewItem` per overdue task; Reporter = move to today, Replanifier = open the task sheet, Abandonner = drop) → **Priorités** (3 `PriorityCard`; empty ones `onPick` open `PickPrioritySheet`: today's open non-priority tasks + a `QuickAdd` that creates a priority) → a `CoachMessage` (`tone="insist"`, from « Coach ») « Trois priorités, c'est le maximum. Termine-en une ou retire-la avant d'en ajouter une autre. » shown for 6 s after a refused 4th → grouped tasks (`SectionHeader` per group) → (habits by routine, added in Task 8) → **À venir** (`SectionHeader` collapsed by default, with `count`). `ensureOccurrences(today)` runs when the screen mounts and when `useToday()` changes.

- [ ] **Step 1: Write the failing tests** (`today2.test.tsx`, same helpers as `today.test.tsx`):
  - `an open task from yesterday waits on Today` (shows under « Pas encore fait »; Reporter moves it to today)
  - `three priorities fill the cards and a fourth is refused with a coach message`
  - `tasks are grouped by time of day`
  - `upcoming deadlines are listed but not counted in the percentage`
  - `progress counts done tasks over planned tasks` (`dayProgress` unit test with a dropped task excluded)
- [ ] **Step 2:** `npx vitest run src/app src/lib` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → green (phase 1 Today tests still pass); check `?demo` in the browser at 375 px and 1280 px, light and dark.
- [ ] **Step 5:** Commit `feat: complete the Today screen with priorities, progress and upcoming`. PR.

### Task 6: Task sheet, quick add and inbox

**Files:**

- Modify: `src/app/TaskSheet.tsx`, `src/app/AddTaskSheet.tsx`, `src/app/InboxScreen.tsx`, `src/app/Sheet.tsx`
- Create: `src/app/RecurrenceField.tsx`, `src/app/tasksheet.test.tsx`

**Interfaces:**

- Consumes: Task 3 `updateTask`, `setPriority`, `createTask`; Task 4 `listTemplates`.
- Quick add chips: Aujourd'hui · Ce soir (today, `time` « 19:00 ») · Demain · Un jour (inbox). `allowPriority` now `true`; a refused star shows the coach message inside the sheet and the task is added without the star.
- Task sheet: title (editable), Priorité star, date chips (same four) + date input, heure (`<input type="time">`), échéance (date + time), « À préparer la veille » checkbox (enabled only with a deadline), durée chips 15 / 30 / 60 / 90 min, répétition (`RecurrenceField`: Jamais · Tous les jours · Certains jours with 7 weekday chips L M M J V S D; choosing a repetition turns the task into a template: `date` null), note (textarea), Supprimer. Every change saves at once (no Save button).
- Inbox: open tasks without a date, then a section « Tâches récurrentes » listing templates with their rule (« Tous les jours », « Lun., mer., ven. »).
- `Sheet`: Escape closes it; focus moves into the sheet on open, Tab stays inside, focus returns to the opener on close (phase 1 ruling).

- [ ] **Step 1: Write the failing tests:**
  - `"Ce soir" plans the task tonight at 19 h`
  - `the star in quick add makes a priority, a fourth is refused`
  - `setting a deadline shows the tag on the card`
  - `choosing "Certains jours" turns the task into a recurring template`
  - `Escape closes the sheet and focus returns to the task`
- [ ] **Step 2:** `npx vitest run src/app` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → green; browser check at 375 px.
- [ ] **Step 5:** Commit `feat: edit task details, quick add for tonight and recurring tasks in the inbox`. PR.

### Task 7: Habits and routines (data, streaks)

**Files:**

- Create: `src/data/habits.ts`, `src/data/streaks.ts`, `src/data/habits.test.ts`, `src/data/streaks.test.ts`

**Interfaces:**

- Consumes: Task 2 `saveRow`, `patchRow`, Dexie tables.
- Produces in `habits.ts`: `createRoutine(name)`, `renameRoutine(id, name)`, `deleteRoutine(id)` (its habits keep living without a routine), `moveRoutine(id, dir: -1 | 1)`; `createHabit(input: { name; icon?; days?; reminderTime?; routineId? })`, `updateHabit(id, patch)`, `archiveHabit(id)`, `moveHabit(id, dir)`; `toggleHabitLog(habitId, date): Promise<void>` — id = `uuidv5(`${habitId}:${date}`, HABIT_NAMESPACE)`; check = save (undelete), uncheck = soft delete; `isScheduled(habit, date): boolean` (`days` empty = every day); `useDayHabits(date): Array<{ routine: Routine | null; habits: Array<{ habit: Habit; done: boolean; streak: number; week: Array<boolean | null> }> }> | undefined` — only scheduled, non-archived habits; routines in `position` order, habits without routine last.
- Produces in `streaks.ts`: `streakOf(habit: Habit, doneDates: Set<string>, today: string): number` — consecutive scheduled days done, counting back from today; today not done yet does not break the streak (count starts from the previous scheduled day); unscheduled days are skipped. `lastDays(habit, doneDates, today, n): Array<{ date; state: 'done' | 'missed' | 'skip'; today: boolean }>` for `StreakGrid` (`skip` = not scheduled).

- [ ] **Step 1: Write the failing tests:**
  - `streak skips unscheduled days and survives an unchecked today`
  - `a missed scheduled day resets the streak`
  - `toggleHabitLog uses one id per habit and day` (check, uncheck, check → one row, not deleted)
  - `day habits are grouped by routine in order`
  - `deleting a routine keeps its habits`
- [ ] **Step 2:** `npx vitest run src/data` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → green.
- [ ] **Step 5:** Commit `feat: add habits, routines and streaks`. PR.

### Task 8: Habits screen and habits on Today

**Files:**

- Create: `src/app/HabitsScreen.tsx`, `src/app/HabitSheet.tsx`, `src/app/RoutineSheet.tsx`, `src/app/HabitsBlock.tsx`, `src/app/habits.test.tsx`
- Modify: `src/app/Shell.tsx` (Habitudes tab; the header `+` adds a habit on that tab), `src/app/TodayScreen.tsx` (renders `HabitsBlock`; percentage includes habits)

**Interfaces:**

- Consumes: Task 7.
- Habits tab: routines (`SectionHeader` with `onAdd`, rename/delete/move in `RoutineSheet`), each habit as `HabitRow` (`streak`, `week`, `time`, check = today's log in one tap); tapping the name opens `HabitSheet`: name, icon picker (the Encre icons `sun`, `moon`, `drop`, `book`, `run`, `laptop`, `focus`, `bell`), days chips L M M J V S D (none selected = tous les jours), heure de rappel (`time`, stored for phase 3), routine select, `StreakGrid` of the last 35 days with legend, Archiver.
- Empty state: « Pas encore d'habitude. Ajoute la première avec + . »

- [ ] **Step 1: Write the failing tests:**
  - `create a habit and check it from Today in one tap`
  - `a habit planned for weekdays is not shown on Saturday`
  - `habits are grouped by routine on Today`
  - `checking a habit raises the day percentage`
- [ ] **Step 2:** `npx vitest run src/app` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → green; browser check of Habits and Today at 375 px, light and dark.
- [ ] **Step 5:** Commit `feat: add the habits screen and habits on Today`. PR.

### Task 9: Settings sheet, sign-out, docs and release

**Files:**

- Create: `src/app/SettingsSheet.tsx`, `src/app/settings.test.tsx`
- Modify: `src/app/Shell.tsx` (header button « Réglages », icon `menu`), `src/ui/theme.ts` (persist the choice in `localStorage['focus.theme']`), `README.md` (roadmap: phase 1 Done, phase 2 Done; screenshot of Today), `docs/guides/deploiement.md` (step 2 also runs after each new migration)

**Interfaces:**

- Settings sheet (the `settings` table arrives in phase 3; phase 2 keeps device-only preferences): Apparence (`SegmentedControl` Système · Clair · Sombre), Se déconnecter (confirmation; refused with « Des modifications attendent d'être envoyées. Reconnecte-toi au réseau d'abord. » while the outbox is not empty; on success, clears every Dexie table and `focus.lastUserId`), app version from `package.json`.

- [ ] **Step 1: Write the failing tests:**
  - `the theme choice survives a reload`
  - `sign-out is refused while changes wait to be sent`
  - `sign-out clears the local data`
- [ ] **Step 2:** `npx vitest run src/app` → FAIL.
- [ ] **Step 3:** Implement; update README and guide; bump `package.json` to `0.2.0`.
- [ ] **Step 4:** `npm test && npm run lint && npm run typecheck && npm run build && npm run check:pwa` → green.
- [ ] **Step 5:** Commit `feat: add settings with theme and sign-out`. PR with `Closes #<issue>`.
- [ ] **Step 6:** Whole-branch review (fresh reviewer, most capable model), fix pass, then show Evan the app running (`?demo` and the deployed preview). **[Evan]** merges the PRs, runs `npx supabase db push --remote`, checks on iPhone and Mac. Then `gh release create v0.2.0 --generate-notes --title "Phase 2 — Cœur quotidien"`.
