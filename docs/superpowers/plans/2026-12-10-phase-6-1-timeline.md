# Phase 6.1 — La timeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On Aujourd'hui, a Liste | Timeline switch shows any day hour by hour; Evan places, moves and resizes tasks by touch or mouse, gets « C'est l'heure de B. Et A, c'est fini ? » at the start of each block, and settles a late task from a « Où en est cette tâche ? » sheet.

**Architecture:** One new synced column, `tasks.evening`, replaces the 19:00 « Ce soir » convention. Pure timeline maths live in `src/lib/timeline.ts`; writes in `src/data/timeline.ts`; the view in `src/app/Timeline.tsx`, with a hand-written Pointer Events hook `src/app/useBlockDrag.ts`. Block notifications are new rules in the shared `supabase/functions/_shared/reminders.ts`, so the Edge Function and the app agree.

**Tech Stack:** React 19, TypeScript, Dexie 4, Supabase Postgres (PGlite tests), Deno Edge Functions, Vitest + Testing Library, Encre UI.

**Spec:** `docs/superpowers/specs/2026-12-10-phase-6-1-timeline-design.md`

## Global Constraints

- French UI, tutoiement, no emoji, Encre tone. Copy: « Liste », « Timeline », « Vue » (label of the switch), « Jour précédent », « Jour suivant », « Aujourd'hui », « À placer », « Ce soir », « maintenant », « en retard », « Focus 25 min », « Où en est cette tâche ? », « prévu 09:00–10:00 », « Pas encore cochée. », « Finie », « Encore 15 min », « Plus tard aujourd'hui », « Demain », « C'est déjà réglé. ».
- Grid step 15 min; a task without `estimateMin` lasts 30 min; block min 15 min; 1 h = 64 px.
- Range: from `quietEnd` floored to the hour to `quietStart` ceiled to the hour, widened to show any block outside it.
- Nothing moves without Evan: no automatic shifting.
- Routines and habits are never dragged; they are checkable on today only.
- Past days are read-only.
- No new dependency.
- Production `db push` and `functions deploy send-reminders` only after Evan's explicit yes (Task 9 stops and asks).
- `npm test` (grep for « Errors » too), `npm run lint`, `npm run typecheck`, `npx prettier --check .` green.

## Review Focus

1. On iPhone a quick swipe that starts on a block scrolls the page and writes nothing; only a 300 ms still press lifts it — pinned in Task 6.
2. B's start notification does not ask about A when A was ticked before B's start, and asks when A is still open — pinned in Task 2.
3. A block moved after its start notification is announced again at its new time; the same time is never announced twice — pinned in Task 2.
4. A block near midnight: its end is capped at 24:00 and « Encore 15 min » never pushes a task past 23:45 — pinned in Task 3.
5. Planning tomorrow shows tomorrow's recurring tasks, and placing one changes only that day's copy — pinned in Task 7.

---

### Task 1: « Ce soir » becomes a mark, not 19:00

**Files:** Create `supabase/migrations/20261212120000_evening.sql`, `supabase/tests/evening.test.ts`; Modify `src/data/types.ts`, `src/data/db.ts` (version 8), `src/sync/tables.ts`, `src/data/tasks.ts`, `src/data/recurrence.ts`, `src/app/when.ts`, `src/app/AddTaskSheet.tsx`, `src/app/TaskSheet.tsx`, `src/lib/progress.ts`, every `Task` fixture (add `evening: false`), `src/sync/sync.test.ts`.

**Produces:**

- `Task.evening: boolean`.
- `TaskPatch` gains `'evening'`.
- `createTask` input gains `evening?: boolean`.
- `planFor(when, today): { date: string | null; time?: null; evening?: boolean }`: `'tonight'` → `{ date: today, evening: true }`.
- `whenOf(date, evening, today)`, which replaces the time argument.
- `TONIGHT` is removed.

Server, in the migration:

```sql
alter table public.tasks add column evening boolean not null default false;
update public.tasks
  set evening = true, time = null, client_updated_at = now()
  where status = 'open' and deleted_at is null and time = '19:00' and date >= current_date;
```

Rules in `updateTask` and `moveTask`:

- A patch with a non-null `time` sets `evening = false`.
- A change of day sets `evening = false`, unless the patch gives `evening`.
- `moveTask` always sets `evening = false`.

In `groupByTimeOfDay`, an `evening` task without a time goes to « Soir ».

In `TaskSheet`, the day chips save `{ date, evening }` from `planFor` (« Ce soir » → `evening: true`; the others → `evening: false`). The old « leaving Ce soir drops 19:00 » code goes. `ensureOccurrences` copies `evening` from the template, as it does the other fields.

- [ ] Write the tests first.
  - Server:
    - an open task dated today at 19:00 becomes `evening = true, time = null` after the migration;
    - a done one, or one dated yesterday, keeps 19:00;
    - the column round-trips.
  - Dexie: upgrading to v8 sets `evening: false` everywhere, except open tasks dated today or later at '19:00', which become `evening: true, time: null` (same rule as the server, with `localDate()`).
  - Sync: `evening` round-trips.
  - Tasks:
    - the « Ce soir » chip creates `{ date: today, time: null, evening: true }`;
    - setting a time clears `evening`;
    - moving to tomorrow clears it;
    - an evening task sits in « Soir » in the list view.
- [ ] FAIL → implement → PASS (`npx vitest run supabase/tests src/sync src/data src/lib src/app`). Commit `feat: « Ce soir » is a mark on the task, not 19:00`.

### Task 2: Block notifications

**Files:** Modify `supabase/functions/_shared/reminders.ts`, `supabase/functions/_shared/coach.ts`, `supabase/functions/_shared/run.ts`, `supabase/functions/_shared/store.ts` (`TASK_COLUMNS` + `estimate_min`, mapped to `estimateMin`), and their tests `reminders.test.ts`, `run.test.ts`, `store.test.ts`, `coach.test.ts`.

**Produces:**

- `RTask.estimateMin: number | null`.
- `CoachSituation` gains `'blockNext' | 'blockEnd'`, each with 3 variants in `CATALOG`. `coachText` params gain `prev?: string` and `end?: string`.
  - `blockNext` uses `{title}` and `{prev}`. The first variant is « C'est l'heure de {title}. Et {prev}, c'est fini ? ».
  - `blockEnd` uses `{title}` and `{end}`. The first variant is « {title} devait finir à {end}. C'est fait ? ».
- `Reminder.checkId?: string`.
- `payloadOf`: when `checkId` is set, `url = /?check=<checkId>`.

The rules, in `plannedReminders(day, data)`, apply to open, non-template tasks dated `day` that have a `time`. A block is [time, time + (estimateMin ?? 30)), capped at 24:00.

- **Start, step `b@HH:MM`:**
  - It comes at the task's time. It replaces rule 6 (`simple`, step `t`).
  - It is added to the task's other series (priority, deadline). Any of those steps that falls in [start − 15 min, start] is dropped.
  - Its text is `blockNext` when there is a previous block A, else `simple`.
  - A is another open timed task of the day whose end falls in (start − 60 min, start]. If there are several, take the latest end.
  - Among tasks starting the same minute, only the first one (by `createdAt`, then `id`) carries the question. The others use `simple`.
  - When there is a previous block, `checkId` is A's id.
- **End, step `e@HH:MM`, with the end time in the key:**
  - It comes at the block's end, with `blockEnd` and `checkId` set to the task's own id.
  - It is skipped when a non-dropped, non-deleted timed task of the day starts in [end, end + 15 min].
- Quiet hours and `tidy` apply as before. Sort each series by time before `tidy`.

- [ ] Write the tests first.
  - A task at 10:00 gets `task:<id>:<day>:b@10:00` at 10:00 with the `simple` text.
  - B at 10:00 with an open A at 09:00 (60 min) gives « C'est l'heure de B. Et A, c'est fini ? » with `checkId` A.
  - The same with A done gives no question.
  - With A ending at 08:30, more than an hour before, there is no question.
  - A priority placed at 10:00 still gets s1, s2 and s3, plus `b@10:00`. Placed at 13:40, its s2 at 13:30 is dropped.
  - B and C both at 10:00: only one of them asks about A.
  - An end question `e@10:00` comes when nothing starts by 10:15, and none comes when B starts at 10:10.
  - The same task moved from 10:00 to 15:00 gets a new key `b@15:00`. With `sentKeys` holding `b@10:00`, the 15:00 one is still due at 15:00.
  - An evening task (no time) gets no reminder.
  - `payloadOf` gives `/?check=<A>`.
  - `store` reads `estimate_min`.
- [ ] FAIL → implement → PASS (`npx vitest run supabase/functions`). Commit `feat: a notification at the start of each block, asking about the one before`.

### Task 3: Timeline maths

**Files:** Create `src/lib/timeline.ts`, `src/lib/timeline.test.ts`.

**Produces** (minutes counted from 00:00):

- `HOUR_PX = 64`, `SNAP_MIN = 15`, `DEFAULT_BLOCK_MIN = 30`, `LAST_START_MIN = 23 * 60 + 45`.
- `toMin(hhmm: string): number`; `toHHMM(min: number): string`; `snap(min: number): number` (to the nearest 15).
- `blockOf(t: { time: string; estimateMin: number | null }): { startMin: number; endMin: number }`. The end is capped at 1440.
- `dayRange(s: { quietEnd: string; quietStart: string }, blocks: Array<{ startMin: number; endMin: number }>): { startMin: number; endMin: number }`.
  - The start is `quietEnd` floored to the hour; the end is `quietStart` ceiled to the hour.
  - If `quietStart <= quietEnd`, the range is 0–1440.
  - The range is widened to whole hours around every block.
- `minToY(min, range)`; `yToMin(y, range)`.
- `layoutBlocks<T extends { id: string; startMin: number; endMin: number }>(items: T[]): Array<T & { column: number; columns: number }>`.
  - Overlapping items form a group.
  - Each item takes the first free column.
  - `columns` is the number of columns in its group.
- `extendPlan(tasks: Array<{ id: string; startMin: number; endMin: number }>, id: string, extra = 15): { estimateMin: number; moves: Array<{ id: string; time: string }> }`. This is the « Encore 15 min » rule:
  1. The task's duration grows by `extra`, and `frontier` = its new end.
  2. Take the later tasks sorted by start (start ≥ the task's start, excluding the task itself).
  3. While a task's start is before `frontier`, it moves to `min(start + extra, LAST_START_MIN)`, and `frontier` becomes the max of `frontier` and its new end.
  4. The first task whose start is not before `frontier` stops the chain.
- `isLate(t: { status: string; time: string | null; estimateMin: number | null; date: string | null }, now: Date): boolean`. It is true when the task is open, has a time and a date, and its block end is before `now`, in local time.

- [ ] Write the tests first.
  - `snap(52) === 45`, `snap(53) === 60`.
  - `blockOf({ time: '23:30', estimateMin: 60 })` ends at 1440.
  - `dayRange` with 07:30 / 22:00 is 420–1320; with a block at 06:00 it starts at 360.
  - Three tasks 09:00–10:00, 09:30–10:30 and 11:00–11:30 lay out as columns 0/2, 1/2 and 0/1.
  - `extendPlan`:
    - A 09:00–10:00, B 10:00–10:30, C 10:30–11:00, D 13:00 → A becomes 75 min, B moves to 10:15, C to 10:45, D stays;
    - a task at 23:40 is never moved past 23:45.
  - `isLate` at 10:01 for a block 09:00–10:00 is true; for a done task it is false.
- [ ] FAIL → implement → PASS (`npx vitest run src/lib/timeline.test.ts`). Commit `feat: timeline maths`.

### Task 4: Timeline data

**Files:** Create `src/data/timeline.ts`, `src/data/timeline.test.ts`.

**Consumes:** Task 1 (`evening`) and Task 3 (`blockOf`, `extendPlan`).

**Produces:**

- `placeTask(id: string, time: string | null, estimateMin?: number): Promise<void>`. It goes through `updateTask`, so `evening` is cleared when a time is given.
- `extendTask(id: string): Promise<void>`. It applies `extendPlan` to the open, timed tasks of the task's day.
- `laterToday(id: string): Promise<void>`. It sets `time: null`.
- `tomorrowTask(id: string): Promise<void>`. It sets `time: null`, then `moveTask(id, addDays(date, 1), { postponed: true })`.
- `useTimelineDay(day: string)` returns `{ placed: Task[]; unplaced: Task[]; evening: Task[]; habits: DayHabitGroup[]; sessions: FocusSession[] } | undefined`.
  - `placed`: tasks of the day that are not dropped and have a time, done ones included.
  - `unplaced`: open tasks with no time and not `evening`.
  - `evening`: open tasks with no time and `evening`.
  - `habits`: `listDayHabits(day)`.
  - `sessions`: non-deleted focus sessions whose `startedAt` falls on that local day.

- [ ] Write the tests first.
  - `placeTask` on an evening task sets the time and clears `evening`.
  - `extendTask` shifts B and C and leaves D, as in Task 3.
  - `laterToday` clears the time.
  - `tomorrowTask` moves the task to tomorrow, without a time, with `postponedCount + 1`.
  - `useTimelineDay` splits a day's tasks into the three lists, leaving out dropped tasks and templates.
- [ ] FAIL → implement → PASS (`npx vitest run src/data/timeline.test.ts`). Commit `feat: timeline writes`.

### Task 5: The timeline view

**Files:** Create `src/app/Timeline.tsx`, `src/app/timeline.test.tsx`; Modify `src/ui/app.css` (`.app-tl`, `.app-tl-hour`, `.app-tl-block`, `.app-tl-routine`, `.app-tl-focus`, `.app-tl-now`, `.app-tl-band`, `.app-tl-late`).

**Consumes:** Tasks 3 and 4.

**Produces:** `Timeline({ day, today, onOpen, onOpenHabit, onAddAt, onCheck }: { day: string; today: string; onOpen: (t: Task) => void; onOpenHabit: (habitId: string) => void; onAddAt: (time: string) => void; onCheck: (t: Task) => void })`.

- **Hours:** one line per hour of `dayRange`, labelled « 08:00 ».
- **Task blocks:** each one is a `button` named « Rapport, 09:00 à 10:00 ». It shows a `Check` labelled « Terminer : Rapport ». A priority is marked as in `TaskCard`. A done task is struck through.
- **Late tasks:** an `isLate` task shows a « en retard » button that calls `onCheck`.
- **Routines and habits** with a `reminderTime`: a block of 15 min. A routine lists its habits. A habit of a routine shown at the same time is not repeated. The habits have a `Check` (`toggleHabitLog`) on `today` only. Tapping a habit's name calls `onOpenHabit(habit.id)`, as `HabitsBlock` does. The routine's own title is not a button.
- **Focus sessions:** a strip with « Focus 25 min », sized by `focusDoneS`.
- **« maintenant »:** a line, shown on `today` only. It uses `useNow`.
- **Bands:** « À placer (n) » and « Ce soir (n) » are lists of chips, each opening `onOpen`. An empty band is not rendered.
- **Empty slot:** a tap calls `onAddAt(toHHMM(snap(yToMin(y))))`.
- **Scrolling on mount:** to the « maintenant » line on today, otherwise to the first block (`scrollIntoView`, guarded for jsdom).
- **Past days** (`day < today`): no `onAddAt`, no checks, no drag.

- [ ] Write the tests first.
  - Two placed tasks render as named blocks in time order.
  - A late task shows « en retard ».
  - The bands list the unplaced and evening tasks.
  - A routine at 07:30 shows its habits with checks today, and without checks tomorrow.
  - « maintenant » is on today only.
  - Clicking an empty slot at y = 64 × 2 (+0) in a range starting at 07:00 calls `onAddAt('09:00')`. Mock `getBoundingClientRect` of the column.
  - On yesterday, nothing is editable.
- [ ] FAIL → implement → PASS (`npx vitest run src/app/timeline.test.tsx`). Commit `feat: the timeline view`.

### Task 6: Drag to place, move and resize

**Files:** Create `src/app/useBlockDrag.ts`, `src/app/drag.test.tsx`; Modify `src/app/Timeline.tsx`, `src/ui/app.css` (`.app-tl-lifted`, `.app-tl-handle`).

**Consumes:** Task 3 (`snap`, `yToMin`) and Task 4 (`placeTask`).

**Produces:** `useBlockDrag(opts: { range; columnRef; scrollRef; onDrop: (id: string, time: string | null, estimateMin?: number) => void; disabled: boolean })` returns the pointer handlers for blocks, chips and the resize handle, and the live preview `{ id, startMin, endMin } | null`.

- **Mouse:** the drag starts after more than 4 px of movement.
- **Touch:**
  - The drag starts after a 300 ms press that moved at most 8 px. The block lifts (`.app-tl-lifted`, `navigator.vibrate?.(10)`).
  - More than 8 px of movement before 300 ms means the finger is scrolling: nothing is lifted or written.
  - While lifted, `touch-action: none` and `setPointerCapture` keep the page still.
- **Move:** start = `snap(original + Δy/HOUR_PX × 60)`, clamped to the range. The live time is shown in the block.
- **Resize:** the handle at the bottom changes `estimateMin` by `snap`, with a minimum of 15.
- **Chip from a band:** the drop time is `snap(yToMin(clientY − column top))`. The chip's duration is its `estimateMin ?? 30`.
- **Drop:**
  - `document.elementFromPoint` inside `[data-drop="unplaced"]` gives `onDrop(id, null)`.
  - Outside the column and the bands, the drop is cancelled and nothing is written.
  - Inside the column, the block is placed.
- **Auto-scroll:** within 40 px of the scroll area's top or bottom, the area scrolls 8 px per animation frame.
- **Escape** cancels a mouse drag.

- [ ] Write the tests first. Use `fireEvent.pointerDown`, `pointerMove` and `pointerUp` with `pointerType`, fake timers for the press, and mocked `elementFromPoint` / `getBoundingClientRect`.
  - Mouse: dragging a 09:00 block down by 64 px drops it at 10:00, and the task's time is '10:00'.
  - Mouse: 3 px of movement does not drag, and a click opens the sheet.
  - Touch: a 300 ms still press, then 32 px down, gives 09:30.
  - Touch: 20 px of movement within 100 ms is no drag and nothing is written.
  - Resize: +32 px on a 30 min block gives `estimateMin` 60.
  - A chip from « À placer » dropped at the 11:00 line is placed at 11:00.
  - A block dropped on « À placer » loses its time.
  - A drop outside is cancelled.
- [ ] FAIL → implement → PASS (`npx vitest run src/app/drag.test.tsx src/app/timeline.test.tsx`). Commit `feat: drag blocks on the timeline`.

### Task 7: The switch on Aujourd'hui

**Files:** Modify `src/app/TodayScreen.tsx`, `src/app/Shell.tsx`, `src/app/AddTaskSheet.tsx` (props `date?: string`, `time?: string`, which date and time new tasks), `src/app/TaskSheet.tsx` (`DURATIONS = [15, 30, 45, 60, 90, 120]`, plus a selected chip for any other `estimateMin`), `src/ui/app.css`; Tests: `src/app/today.test.tsx` (or a new `src/app/todayTimeline.test.tsx`), `src/app/tasksheet.test.tsx`.

**Consumes:** Task 5 (`Timeline`) and Task 4.

**Produces:**

- A `SegmentedControl` labelled « Vue » with the values « Liste » and « Timeline », saved in `localStorage['focus.todayView']`, default « Liste ».
- **In Timeline mode:**
  - `IconButton`s « Jour précédent » and « Jour suivant » next to the day title, and a « Aujourd'hui » button when the shown day is not today.
  - `ensureOccurrences(shownDay)` runs whenever the shown day changes.
  - **Today:** banners, `PushCard`, progress, priorities, `FocusLaunch`, coach and habits stay as they are. The Matin / Après-midi / Soir sections are replaced by `Timeline`. Upcoming, Week and Later blocks stay below.
  - **Another day:** only the title, the switch and `Timeline`.
  - `onAddAt(time)` opens `AddTaskSheet` with `date = shownDay` and `time`.
  - `onCheck` opens `CheckSheet` (Task 8).

- [ ] Write the tests first.
  - The switch remembers « Timeline » across a remount.
  - « Jour suivant » shows tomorrow without the priorities.
  - A weekly task's occurrence for tomorrow appears in tomorrow's « À placer ». Placing it changes only that copy; the template keeps `time: null`.
  - Tapping 09:00 on tomorrow opens the add sheet, and the new task has tomorrow's date and 09:00.
  - A 75 min task shows a selected « 1 h 15 » chip.
- [ ] FAIL → implement → PASS (`npx vitest run src/app`). Commit `feat: Liste | Timeline on Aujourd'hui`.

### Task 8: « Où en est cette tâche ? »

**Files:** Create `src/app/CheckSheet.tsx`, `src/app/checkSheet.test.tsx`; Modify `src/push/openLinks.ts` (+ `check` param, `onCheck` callback) and its test, `src/app/Shell.tsx`.

**Consumes:** Task 4 (`extendTask`, `laterToday`, `tomorrowTask`) and Task 2 (the `/?check=<id>` links).

**Produces:** `CheckSheet({ taskId, onClose })`.

- It shows « Où en est cette tâche ? », then « Rapport · prévu 09:00–10:00 » and « Pas encore cochée. ».
- It has four buttons:
  - « Finie » calls `completeTask`;
  - « Encore 15 min » calls `extendTask`;
  - « Plus tard aujourd'hui » calls `laterToday`;
  - « Demain » calls `tomorrowTask`.
- Each button closes the sheet.
- A task that is done, dropped, deleted or missing shows « C'est déjà réglé. » and closes after 1.5 s.
- `/?check=<id>` opens it, both at start and from a service worker `open` message.

- [ ] Write the tests first.
  - Each button does its write and closes the sheet.
  - A done task shows « C'est déjà réglé. ».
  - `useOpenLinks` calls `onCheck('t1')` for `?check=t1` and strips the param.
- [ ] FAIL → implement → PASS (`npx vitest run src/app/checkSheet.test.tsx src/push`). Commit `feat: the « Où en est cette tâche ? » sheet`.

### Task 9: Docs, full check, production

**Files:** Modify `README.md`: add the roadmap row « 6. Timeline and coach » (« In progress »), and a « How it works » bullet on the timeline and block notifications.

- [ ] Run `npm test 2>&1 | tee` into the workspace and check for « failed » and « Errors ». Run `npm run lint`, `npm run typecheck` and `npx prettier --check .`. Commit `docs: the timeline`.
- [ ] Production, **after Evan's explicit yes only**:
  1. `npx supabase db push --remote --dry-run` from `~/Documents/Claude/App`. It must list only `20261212120000_evening.sql`.
  2. After his yes, run `npx supabase db push --remote --yes`.
  3. Verify read-only that the `evening` column exists.
  4. Then `npx supabase functions deploy send-reminders` (again only after his yes).
