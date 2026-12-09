# Phase 5.3 — La semaine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On Sunday evening Evan sees his week on one screen and prepares the next one with a single « C'est prêt »; the tasks picked for the week show on Today and first in the evening review.

**Architecture:** `tasks.week_of` and a synced `week_reviews` table follow the local-first pattern (Dexie + outbox, Supabase `lww()` + RLS). Pure week rules in `src/lib/week.ts`; reads and writes in `src/data/weeks.ts`; a `WeekScreen` behind a Jour | Semaine switch in the Bilan tab; a « Cette semaine » block on Today and in `PlanNext`.

**Tech Stack:** React 19, TypeScript, Dexie 4, Supabase Postgres (PGlite tests), Vitest + Testing Library, Encre UI.

**Spec:** `docs/superpowers/specs/2026-12-09-semaine-simple-design.md` (replaces §7.3–7.4 of `2026-12-07-phase-5-bilan-design.md`; §7.1–7.2 stay).

## Global Constraints

- French UI, tutoiement, no emoji. Copy: « Jour », « Semaine », « Ta semaine · 7 → 13 décembre », « Semaine précédente », « Semaine suivante », « Priorités 15/21 · Focus 8 h 40 · Habitudes 82 % », « +6 faites · 3 h 20 de focus · 55 % », « Reportées plusieurs fois », « (3 fois) », « Semaine prochaine · … » / « Cette semaine · … », « Pas finies », « Retirer », « Abandonner : X », « Cette semaine : X » (checkbox), « Échéances », « C'est prêt », « Ta semaine est prête. », « Préparer la semaine », « Terminer la semaine dernière ».
- A week runs Monday → Sunday; `week_of` is that Monday ('YYYY-MM-DD').
- Week figures are computed from the data (tasks, habits, sessions), not from stored day summaries.
- « Cette semaine » = open, undated, not deleted, `weekOf !== null && weekOf <= monday(day)`.
- Production `db push` only after Evan's explicit yes.
- `npm test` (no « Errors »), `npm run lint`, `npm run typecheck` green.

## Review Focus

1. A task picked for next week on Sunday must not show in Today's « Cette semaine » until Monday, but must show in Sunday's evening review planning Monday — pinned in Task 4.
2. A week task never leaves the list by itself on Monday, even if the week review was skipped — pinned in Task 2.
3. Catch-up: Monday–Saturday with last week unvalidated prepares the week already started (« Cette semaine · … »); only one week back — pinned in Task 2.
4. A day with no review still has its % in the week bars — pinned in Task 2.
5. The same task is never listed twice in the evening review (« Cette semaine » and « Prochaines de tes projets ») — pinned in Task 4.

---

### Task 1: Week data (server, local, sync)

**Files:** Create `supabase/migrations/20261211120000_weeks.sql`, `supabase/tests/weeks.test.ts`; Modify `src/data/types.ts`, `src/data/db.ts` (version 7), `src/sync/tables.ts`, `src/data/tasks.ts` (`weekOf: null`), test fixtures, `src/sync/sync.test.ts`.

**Produces:** `Task.weekOf: string | null`; `interface WeekReview extends Synced { weekOf: string; validatedAt: string }`; `SyncedTable` + `'week_reviews'`; `db.weekReviews` (`'id, weekOf'`); `TABLES.week_reviews`; `TABLE_ORDER` ends with `'week_reviews'`. Server: `tasks.week_of date`; `public.week_reviews (… week_of date not null, validated_at timestamptz not null, unique (user_id, week_of))` with lww, 4 RLS policies, grants, realtime.

- [ ] Tests: week reviews are private; one per user and week (`23505`); a task keeps its `week_of`; round-trips of `week_of` and a week review; upgrading to v7 sets `weekOf: null`.
- [ ] FAIL → implement → PASS (`npx vitest run supabase/tests src/sync src/data`). Commit `feat: week of a task and week reviews`.

### Task 2: Week rules and writes

**Files:** Create `src/lib/week.ts` + test, `src/data/weeks.ts` + test.

**Produces:**

- `mondayOf(day: string): string`; `weekDays(monday: string): string[]` (7 days);
- `weekToReview(reviewDay: string, lastWeekValidated: boolean, thisWeekValidated: boolean): string | null` — Sunday and this week not validated → this Monday; otherwise last week not validated → last Monday; else null;
- `formatWeekRange(monday)` → « 7 → 13 décembre » (« 29 décembre → 4 janvier » across months);
- `weekSummary(days: Array<{ date; summary: ReviewSummary; validated: boolean }>)` → `{ priorities: {done,total}; focusMin; habitsPercent: number | null }`;
- data: `listWeekTasks(day)` (« Cette semaine »), `setWeekOf(taskId, monday | null)`, `closeWeek(reviewed: string, prepared: string)` (carried → prepared, then save `week_reviews` row with id `uuidv5(user:week:monday)`), `useWeekReview(monday)`, `useWeekDays(monday)` (per-day `reviewSummary` from `listDayTasks`, `listDayHabits`, `focusMinutesOn`, plus validated flag), `useWeekTasks(day)`.

- [ ] Tests: `mondayOf` of a Sunday and a Monday; `weekToReview` on Sunday, Wednesday with last week open / validated, Sunday with this week validated; a task with an old `weekOf` is still listed; a task with `weekOf` = next Monday is not listed today but is on that Monday; `closeWeek` moves carried tasks and saves one review; a day with no review has its % in `useWeekDays`.
- [ ] FAIL → implement → PASS. Commit `feat: week rules`.

### Task 3: « Ta semaine » in the Bilan tab

**Files:** Create `src/app/WeekScreen.tsx`, `src/app/week.test.tsx`; Modify `src/app/ReviewScreen.tsx` (Jour | Semaine `SegmentedControl` labelled « Bilan », done-screen button), `src/ui/app.css`.

**Produces:** `WeekScreen({ due, onOpen })` showing the summary of the shown week (arrows; starts on `due ?? current Monday`) and, when the shown week is `due` and not validated, the prepare part.

- [ ] Tests: the week bars show each day's % with a mark for a validated day; the stats line and a project line « +1 faite… »; on Sunday the prepare part lists an unfinished week task under « Pas finies » and the project's next tasks with checkboxes; checking one sets `weekOf` to next Monday; « C'est prêt » carries the unfinished task and shows « Ta semaine est prête. »; on Wednesday with last week not validated the title says « Cette semaine · … »; the day's done screen on Sunday offers « Préparer la semaine ».
- [ ] FAIL → implement → PASS. Commit `feat: the week review screen`.

### Task 4: « Cette semaine » on Today and in the evening review

**Files:** Create `src/app/WeekBlock.tsx`; Modify `src/app/TodayScreen.tsx`, `src/app/PlanTomorrow.tsx`, tests `src/app/later.test.tsx`, `src/app/review.test.tsx`; `README.md`.

- [ ] Tests: Today shows a folded « Cette semaine (1) » for a task of this week and not for next week's; Sunday's review (planning Monday) lists next week's task under « Cette semaine » with « Prévoir demain : X »; that task is not repeated in « Prochaines de tes projets ».
- [ ] FAIL → implement → PASS; full suite, lint, typecheck. Commit `feat: this week's tasks on Today and in the evening review`.
- [ ] Production (after Evan's yes): `npx supabase db push --remote`.
