# Phase 5.1 — Bilan du soir Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every evening Evan sees his day (%, priorities, focus, habits), decides every unfinished task, validates the review, then plans tomorrow; one notification at the review time invites him, and a missed review comes back the next morning.

**Architecture:** A new synced table `day_reviews` (deterministic id per user and day) records validated reviews; `tasks.postponed_count` counts postponements for step 3. Pure rules (which day to review, where « Reporter » sends a task, the summary) live in `src/lib/review.ts`; actions and hooks in `src/data/reviews.ts`; the Bilan tab is `ReviewScreen` + `PlanTomorrow`. The evening notification is one more reminder kind in the shared `plannedReminders`, sent by the existing `send-reminders` cron.

**Tech Stack:** React 19, TypeScript, Dexie 4, Supabase (Postgres, Deno Edge Function `send-reminders`), Vitest + Testing Library, PGlite for migration tests.

**Spec:** `docs/superpowers/specs/2026-12-07-phase-5-bilan-design.md` §5 (step 1 only), on top of `docs/superpowers/specs/2026-12-03-app-focus-design.md` §5.3, §5.5.

## Global Constraints

- French UI, tutoiement, no emoji in copy; coach words demanding but kind, gender-neutral, 3 variants per situation (existing coach test).
- English code, Conventional Commits, every commit ends with `Refs #41` and the `Co-Authored-By` line.
- Every synced table: common columns (`id`, `user_id`, `created_at`, `updated_at`, `client_updated_at`, `deleted_at`), the `public.lww()` trigger, RLS « own rows », Realtime publication, `grant select … to service_role` when the cron reads it.
- Local-first: the UI writes Dexie through `saveRow` / `patchRow`; never waits for the network.
- **The review day ends at 4 h** (spec §5.1): between 00:00 and 03:59 the review day is the previous date. Only the Bilan uses this; Today still flips at midnight.
- Deciding a task: at most 2 taps (anti-goal). One evening notification, never insisting.
- A validated review is never reopened nor rewritten (spec §5.3).
- Production steps (`db push`, deploy) only after Evan's explicit yes; `npx supabase db push --remote` from the project folder.

## Review Focus

1. **Review after midnight** (Evan opens Bilan at 00:30): he sees the evening's day, not the new one; « Reporter » sends a task to the day that just started; « Planifier demain » plans that same day. Tests: Task 3 `reviewDay`, `postponeDate`; Task 4 « after midnight ».
2. **Several days without a review** (tasks left open 3 days ago and yesterday): yesterday's bilan lists all of them, oldest first; « Reporter » sends each one to today, never to a past day. Tests: Task 3 `listUndecided`, `postponeDate`; Task 4 « yesterday first ».
3. **A postponed priority lands on a full day**: it loses its star (existing `moveTask` rule) and `postponedCount` goes up by exactly one per decision. Test: Task 3 « postpone counts once and keeps the 3-priority rule ».
4. **Two devices validate the same day** (offline, synced later): one row (same id), and validating again never rewrites the first summary. Tests: Task 1 « one review per day », Task 3 « validating twice keeps the first summary ».
5. **The notification when it should stay quiet**: day already validated, review time inside quiet hours, or a second cron run: no notification. Test: Task 2 review reminder tests.

---

### Task 1: Schema — `day_reviews` and `tasks.postponed_count`

**Files:**

- Create: `supabase/migrations/20261208120000_day_reviews.sql`
- Test: `supabase/tests/review.test.ts`

**Interfaces:**

- Produces: table `public.day_reviews (id uuid pk, user_id uuid default auth.uid(), date date not null, validated_at timestamptz not null, planned_at timestamptz, summary jsonb not null default '{}'::jsonb, created_at, updated_at, client_updated_at, deleted_at, unique (user_id, date))`; column `public.tasks.postponed_count int not null default 0 check (postponed_count >= 0)`.

- [ ] **Step 1: Write the failing tests** in `supabase/tests/review.test.ts` (same helpers as `supabase/tests/focus.test.ts`: `freshDb`, `asUser`, `A`, `B`):
  - `day reviews are private to their owner` — A inserts a review for `2026-12-07`; B selects 0 rows and updates 0 rows.
  - `day reviews keep the newer write` — upsert `planned_at` with `client_updated_at` 21:05, then an older one at 21:01 → `planned_at` of the 21:05 write stays.
  - `one review per day` — a second row with another id and the same `(user_id, date)` fails with code `23505`.
  - `tasks count their postponements` — a new task has `postponed_count = 0`; setting `-1` fails with `23514`.
  - `the reminder cron can read reviews` — `has_table_privilege('service_role', 'public.day_reviews', 'select')` is true.

- [ ] **Step 2: Run** `npx vitest run supabase/tests/review.test.ts` — Expected: FAIL (`relation "public.day_reviews" does not exist`).

- [ ] **Step 3: Write the migration**, copying the shape of `20261207120000_focus.sql` for `focus_sessions` (index `(user_id, updated_at)`, lww trigger, RLS 4 policies, grants, realtime) plus `grant select on public.day_reviews to service_role`; and `alter table public.tasks add column postponed_count …`.

- [ ] **Step 4: Run** the test file — Expected: PASS. Then `npx vitest run supabase/tests` — Expected: PASS.

- [ ] **Step 5: Commit** `feat: day reviews table and postponement count`.

### Task 2: Coach words and the evening notification (shared, server)

**Files:**

- Modify: `supabase/functions/_shared/reminders.ts`, `coach.ts`, `run.ts`, `store.ts`
- Test: `supabase/functions/_shared/coach.test.ts`, `reminders.test.ts`, `run.test.ts`, `store.test.ts`

**Interfaces:**

- Produces:
  - `CoachSituation` gains `'reviewHigh' | 'reviewMid' | 'reviewLow' | 'reviewEmpty' | 'reviewPlanned' | 'reviewEvening'` (3 variants each in `CATALOG`, no `{title}`).
  - `reviewCoach(percent: number | null, seed: string): string` in `coach.ts`: `null` → `reviewEmpty`; `>= 80` → `reviewHigh`; `< 40` → `reviewLow`; else `reviewMid`; via `coachText(situation, seed, 0)`.
  - `ReminderData.reviewed?: string[]` — dates (`YYYY-MM-DD`) whose review is validated.
  - `Reminder['kind']` gains `'review'`; the review reminder has `targetId: ''`, `step: 'evening'`, key `review::<day>:evening`, `title: 'Bilan du soir'`, `situation: 'reviewEvening'`.
  - `payloadOf` for `'review'` → `{ title: 'Bilan du soir', body, tag: 'review', url: '/?review=1' }`.

- [ ] **Step 1: Write the failing tests**
  - `coach.test.ts`: `every review situation has its words` — each of the 6 situations has ≥ 3 variants; `reviewCoach(85,'d')` ∈ `CATALOG.reviewHigh`, `reviewCoach(39,'d')` ∈ `reviewLow`, `reviewCoach(60,'d')` ∈ `reviewMid`, `reviewCoach(null,'d')` ∈ `reviewEmpty`.
  - `reminders.test.ts` (existing helpers, settings `reviewTime '21:00'`, `quietStart '22:00'`, Europe/Paris):
    - `the evening review is planned at the review time` — `plannedReminders('2026-12-07', data)` contains `{ kind: 'review', key: 'review::2026-12-07:evening', at: 2026-12-07T20:00:00Z }`.
    - `no evening review once the day is validated` — with `reviewed: ['2026-12-07']`, none.
    - `no evening review in quiet hours` — `reviewTime '22:30'` → none.
    - `the review reminder is due once` — `dueReminders` at 21:03 with the key in `sentKeys` → none.
  - `run.test.ts`: `a review reminder opens the Bilan` — payload `{ title: 'Bilan du soir', tag: 'review', url: '/?review=1' }`.
  - `store.test.ts`: `loadUser returns the validated review days` — the fake client's `day_reviews` rows for yesterday (validated) and a deleted one → `data.reviewed` equals `['<yesterday>']`.

- [ ] **Step 2: Run** `npx vitest run supabase/functions/_shared` — Expected: FAIL on the new tests.

- [ ] **Step 3: Implement.** In `plannedReminders`, after habits: unless `data.reviewed?.includes(day)`, `add('review', '', 'Bilan du soir', [{ step: 'evening', at: zonedInstant(day, s.reviewTime, tz), situation: 'reviewEvening', deadline: null }])` — `tidy` already drops quiet hours. `store.loadUser` adds `db.from('day_reviews').select('date').eq('user_id', userId).is('deleted_at', null).gte('date', yesterday)`. `claim` needs no change (all target columns null).

- [ ] **Step 4: Run** `npx vitest run supabase/functions/_shared && (cd supabase/functions/send-reminders && deno check index.ts)` — Expected: PASS.

- [ ] **Step 5: Commit** `feat: evening review notification and review coach words`.

### Task 3: Review data on the device

**Files:**

- Create: `src/lib/review.ts`, `src/lib/review.test.ts`, `src/data/reviews.ts`, `src/data/reviews.test.ts`
- Modify: `src/data/types.ts`, `src/data/db.ts`, `src/sync/tables.ts`, `src/data/tasks.ts`, `src/sync/sync.test.ts`

**Interfaces:**

- Consumes: Task 1 columns; `moveTask`, `listDayTasks`, `listDayHabits`, `focusMinutesOn`, `addDays`, `localDate`.
- Produces:
  - `types.ts`: `SyncedTable` gains `'day_reviews'`; `Task.postponedCount: number`; `interface ReviewSummary { percent: number | null; done: number; total: number; priorities: { done: number; total: number }; focusMin: number; habits: { done: number; total: number } }`; `interface DayReview extends Synced { date: string; validatedAt: string; plannedAt: string | null; summary: ReviewSummary }`.
  - `db.ts` version 5: `dayReviews: 'id, date'`; upgrade sets `postponedCount: 0` on tasks that lack it.
  - `tables.ts`: `day_reviews` mapping (snake ↔ camel), appended to `TABLE_ORDER`; `tasks` maps `postponed_count`.
  - `src/lib/review.ts` (pure):
    - `REVIEW_DAY_END = '04:00'`
    - `reviewDay(now: Date): string` — `localDate(now)`, or the day before when the local time is before `04:00`.
    - `postponeDate(reviewDay: string, today: string): string` — `addDays(reviewDay, 1)`, or `today` if that is earlier.
    - `pickReviewDay(current: string, yesterdayValidated: boolean, olderUndecided: number): string` — `addDays(current, -1)` when `!yesterdayValidated && olderUndecided > 0`, else `current`.
    - `reviewSummary(tasks: Task[], habits: Array<{ done: boolean }>, focusMin: number): ReviewSummary` — `done/total` from `dayProgress`; `percent = total ? Math.round(done * 100 / total) : null`; priorities = tasks with `isPriority`, not dropped, not deleted.
  - `src/data/tasks.ts`: `listUndecided(day: string): Promise<Task[]>` — open, not deleted, `templateId === null`, `date <= day`, sorted like `listOverdueTasks` (which becomes `listUndecided(addDays(today, -1))`); `useUndecided(day)`.
  - `src/data/reviews.ts`:
    - `reviewId(date: string): string` — `uuidv5(\`${localStorage.getItem('focus.lastUserId') ?? 'demo'}:${date}\`, REVIEW_NAMESPACE)` (new fixed namespace constant).
    - `postponeTask(id: string, reviewDay: string, today: string): Promise<void>` — `moveTask(id, postponeDate(reviewDay, today))` then `postponedCount + 1`.
    - `rescheduleTask(id: string, date: string | null): Promise<void>` — `moveTask`; `postponedCount + 1` when `date === null` or `date > old date`.
    - `validateReview(date: string, summary: ReviewSummary): Promise<void>` — no-op if a non-deleted review for `date` exists; else `saveRow('day_reviews', …)`.
    - `markPlanned(date: string): Promise<void>` — sets `plannedAt` once.
    - `useReview(date: string): DayReview | null | undefined`.
    - `useDaySummary(date: string): ReviewSummary | undefined` — live query over `listDayTasks`, `listDayHabits`, focus sessions.

- [ ] **Step 1: Write the failing tests**
  - `src/lib/review.test.ts`:
    - `the review day ends at 4 am` — `reviewDay(new Date(2026,11,8,0,30)) === '2026-12-07'`; at `03:59` → `'2026-12-07'`; at `04:00` → `'2026-12-08'`; at `21:00` on the 7th → `'2026-12-07'`.
    - `postponing never lands in the past` — `postponeDate('2026-12-07','2026-12-07') === '2026-12-08'`; `postponeDate('2026-12-07','2026-12-08') === '2026-12-08'`; `postponeDate('2026-12-05','2026-12-08') === '2026-12-08'`.
    - `yesterday comes first only when it is unvalidated and has tasks left` — `pickReviewDay('2026-12-08', false, 2) === '2026-12-07'`; `(…, true, 2)` → `'2026-12-08'`; `(…, false, 0)` → `'2026-12-08'`.
    - `the summary of a day` — 2 tasks done of 4 (one dropped excluded → 2/3 tasks), 1 of 2 habits, priorities 1 done of 2, focus 75 → `{ percent: 60, done: 3, total: 5, priorities: { done: 1, total: 2 }, focusMin: 75, habits: { done: 1, total: 2 } }`; empty day → `percent: null`.
  - `src/data/reviews.test.ts` (fake-indexeddb like `src/data/focus.test.ts`):
    - `undecided tasks are every open task up to the day, oldest first, without missed repeats` — tasks on the 5th, 7th (open), 7th (done), 8th, and a template occurrence on the 6th → `listUndecided('2026-12-07')` titles `['5th', '7th']`.
    - `postpone counts once and keeps the 3-priority rule` — a priority on the 7th, the 8th already has 3 priorities → after `postponeTask(id,'2026-12-07','2026-12-07')`: `date '2026-12-08'`, `isPriority false`, `postponedCount 1`.
    - `rescheduling earlier does not count` — from the 10th to the 9th → count stays 0; to `null` → 1.
    - `validating twice keeps the first summary` — two `validateReview('2026-12-07', …)` with different percents → one row, first summary, id `reviewId('2026-12-07')`.
  - `src/sync/sync.test.ts`: `day reviews and postponements round-trip` (toRow/fromRow) and `upgrading to version 5 gives tasks a zero count`.

- [ ] **Step 2: Run** `npx vitest run src/lib/review.test.ts src/data/reviews.test.ts src/sync/sync.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement** the interfaces above.

- [ ] **Step 4: Run** the same, then `npm test` — Expected: PASS.

- [ ] **Step 5: Commit** `feat: day reviews and postponements on the device and in sync`.

### Task 4: The Bilan tab — summary, decisions, validation, Today banner

**Files:**

- Create: `src/app/ReviewScreen.tsx`, `src/app/RescheduleSheet.tsx`, `src/app/ReviewBanner.tsx`, `src/app/review.test.tsx`
- Modify: `src/app/Shell.tsx`, `src/app/TodayScreen.tsx`, `src/push/openLinks.ts`, `src/app/today2.test.tsx`, `src/app/app.css`
- Delete: `src/app/OverdueBlock.tsx`

**Interfaces:**

- Consumes: Task 3 (`reviewDay`, `pickReviewDay`, `postponeTask`, `rescheduleTask`, `validateReview`, `useReview`, `useDaySummary`, `useUndecided`), Task 2 `reviewCoach`, Encre `DayProgress`, `ReviewItem`, `CoachMessage`, `Button`, `Sheet`; `formatDayTitle`, `formatDuration`.
- Produces: `ReviewScreen()`. What it shows: `shown = justValidated ?? pickReviewDay(…)`, where `justValidated` is component state set when a review is validated during this visit (cleared on unmount, i.e. when the tab is left). For `shown`: not validated → the review; validated, not planned → `PlanTomorrow` (Task 5; until then, the summary and `Bilan validé`); planned → the end view. So the morning catch-up goes review of yesterday → planning today, and today's review comes at the next visit. `ReviewBanner({ today, onOpen })`; `useOpenLinks(onTask, onHabit, onFocus, onReview)` with `?review=1`.

UI copy (exact): title `Bilan · <formatDayTitle>` or `Bilan d'hier · <…>` when the day shown is before `reviewDay(now)`; stats line `Priorités {d}/{t} · Focus {formatDuration} · Habitudes {d}/{t}` (`Focus 0 min` when none); section `À décider ({n})`; button `Valider le bilan`, disabled with hint `Encore {n} à décider` (`Encore 1 à décider`); banner `Bilan d'hier à terminer · {n} tâche(s) à décider`; reschedule sheet title `Replanifier`, buttons `Demain`, `À trier`, a date input labelled `Autre jour`.

- [ ] **Step 1: Write the failing tests** in `src/app/review.test.tsx` (pattern of `src/app/focus.test.tsx`: `vi.useFakeTimers({ toFake: ['Date'] })`, `setSystemTime`):
  - `the evening review shows the day and asks for every open task` — at 21:00 on the 7th: 1 priority done, 1 task open, focus session of 25 min done → tab Bilan shows `Bilan · lundi 7 décembre`, `Priorités 1/1 · Focus 25 min · Habitudes 0/0`, a coach text ∈ `CATALOG.reviewMid` (50 %), `À décider (1)`, `Valider le bilan` disabled, `Encore 1 à décider`.
  - `Reporter sends the task to tomorrow and validation records the day` — click `Reporter` → task date `2026-12-08`, `postponedCount 1`; `Valider le bilan` enabled → click → a `dayReviews` row for the 7th with `summary.percent`.
  - `Replanifier offers tomorrow, another day or the inbox` — `À trier` → task date `null`.
  - `Abandonner drops the task`.
  - `after midnight the review is still the evening's` — at 00:30 on the 8th, title `Bilan · lundi 7 décembre`; `Reporter` → date `2026-12-08`.
  - `yesterday first, then today` — yesterday unvalidated with a task left on the 5th and the 7th; on the 8th at 09:00 → `Bilan d'hier · lundi 7 décembre`, both tasks listed (5th first); decide both, validate → `Bilan validé` for the 7th; leave the tab and come back → `Bilan · mardi 8 décembre`.
  - `the Today banner opens yesterday's review` — banner `Bilan d'hier à terminer · 1 tâche à décider` → click → Bilan tab, `Bilan d'hier`.
  - `a notification link opens the Bilan` — `/?review=1` → Bilan tab; address cleaned.
  - Update `today2.test.tsx` « an open task from yesterday waits on Today » to the banner.

- [ ] **Step 2: Run** `npx vitest run src/app/review.test.tsx src/app/today2.test.tsx` — Expected: FAIL.

- [ ] **Step 3: Implement.** The day shown: `pickReviewDay(reviewDay(now), yesterdayReview validated, undecided up to the day before count)`; re-evaluated with a minute ticker (`useNow`). `Reporter` → `postponeTask(id, day, localDate())`; `Replanifier` → `RescheduleSheet` (`Demain` = `postponeDate(day, today)`, date input, `À trier` = `null`) → `rescheduleTask`; `Abandonner` → `dropTask`. Validate → `validateReview(day, summary)`. Shell renders `ReviewScreen` on the `review` tab (no more « Arrive bientôt »).

- [ ] **Step 4: Run** the tests, then `npm test && npm run lint && npm run typecheck` — Expected: PASS.

- [ ] **Step 5: Check in the browser** (`?demo`, 375 px, light and dark): banner, Bilan with tasks to decide, validated state. Fix anything off.

- [ ] **Step 6: Commit** `feat: evening review screen and the yesterday banner`.

### Task 5: Planifier demain

**Files:**

- Create: `src/app/PlanTomorrow.tsx`, `src/app/planTomorrow.test.tsx`
- Modify: `src/app/ReviewScreen.tsx`, `src/app/app.css`

**Interfaces:**

- Consumes: `markPlanned`, `useReview`, `postponeDate` (Task 3); `starTask`, `setPriority` (existing; the 3-priority notice), `createTask`, `moveTask`, `useDayTasks`, `useInboxTasks`, `useDayHabits`; Encre `QuickAdd`, `PriorityCard` or star buttons, `CoachMessage`.
- Produces: `PlanTomorrow({ day: string, tomorrow: string })`.

UI copy (exact): title `Demain · <formatDayTitle(tomorrow)>`; sections `Priorités`, `Tâches`, `Depuis À trier`, `Échéances`, `Habitudes`; star button label `Priorité : {title}` (`aria-pressed`); inbox button `Demain` labelled `Prévoir demain : {title}`; final button `C'est prêt`; end view = coach `reviewPlanned` + `Demain est prêt.`

- [ ] **Step 1: Write the failing tests** in `src/app/planTomorrow.test.tsx`:
  - `after validating, tomorrow can be planned` — validate the 7th → `Demain · mardi 8 décembre` appears with the task postponed tonight under `Tâches`.
  - `a star makes a task tomorrow's priority, a fourth is refused` — 3 stars → 3 priorities on the 8th; a 4th → the existing limit message, still 3.
  - `a task from the inbox goes to tomorrow in one tap` — `Prévoir demain : Lire` → date `2026-12-08`.
  - `a new task is added to tomorrow` — `QuickAdd` → task dated the 8th.
  - `deadlines and habits of tomorrow are shown` — a task with `deadlineAt` on the 8th 14:00 (dated the 6th) and a habit scheduled on Tuesdays are listed.
  - `C'est prêt records the plan and ends with the coach` — `plannedAt` set; coach text ∈ `CATALOG.reviewPlanned`; reopening the tab shows the end view.
  - `the morning review plans today` — yesterday's review done at 09:00 on the 8th → title `Demain · mardi 8 décembre` is replaced by `Aujourd'hui · mardi 8 décembre` (the planned day is `postponeDate(day, today)`).

- [ ] **Step 2: Run** `npx vitest run src/app/planTomorrow.test.tsx` — Expected: FAIL.

- [ ] **Step 3: Implement** `PlanTomorrow`; the planned day is `postponeDate(day, localDate())`; its title says `Aujourd'hui` when it equals today. Deadlines = open, non-deleted tasks whose `deadlineAt` local date is that day. Habits = `useDayHabits(day)` names.

- [ ] **Step 4: Run** the tests, then `npm test && npm run lint && npm run typecheck` — Expected: PASS.

- [ ] **Step 5: Check in the browser** at 375 px, light and dark.

- [ ] **Step 6: Commit** `feat: plan tomorrow after the evening review`.

### Task 6: Docs, version, review, PR, release

**Files:**

- Modify: `README.md` (roadmap: phase 5 « In progress », the Bilan in « How it works »), `package.json` (`0.5.0`), `docs/guides/deploiement.md` (new « ## 11. Bilan du soir » : `npx supabase db push --remote`, then `npx supabase functions deploy send-reminders --no-verify-jwt`).

- [ ] **Step 1:** Write the docs; `npm run format` (revert formatting of unrelated files).
- [ ] **Step 2:** `npm test && npm run lint && npm run typecheck && npm run build && npm run check:pwa && npm run build:extension` — Expected: PASS.
- [ ] **Step 3: Commit** `docs: evening review guide and v0.5.0`.
- [ ] **Step 4:** Whole-branch review (fresh reviewer), one fix pass, PR to `main` with `Closes #41`.
- [ ] **Step 5 (needs Evan's yes):** `npx supabase db push --remote`; `npx supabase functions deploy send-reminders --no-verify-jwt`.
- [ ] **Step 6 (Evan, on device):** an evening review on the iPhone: notification at 21 h, decide, validate, plan tomorrow; the next morning without a review, the banner.
- [ ] **Step 7:** After Evan confirms, `gh release create v0.5.0 --title "Phase 5.1 — Bilan du soir" --generate-notes` (extension zip unchanged: attach `extension/focus-extension.zip` rebuilt from `main`).
