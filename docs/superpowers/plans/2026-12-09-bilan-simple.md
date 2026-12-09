# Un bilan du soir sur un seul écran — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The evening review fits on one screen with one button, and tasks planned after today are visible on Today.

**Architecture:** Two data helpers (`listLaterTasks`, `closeDay`) feed two UI changes: a `LaterBlock` at the bottom of Today, and `ReviewScreen` merging the old review and `PlanTomorrow` into one view. No schema change: `day_reviews.validated_at` and `planned_at` are written together by `closeDay`.

**Tech Stack:** React 19, TypeScript, Dexie (`useLiveQuery`), Vitest + Testing Library, Encre UI.

**Spec:** `docs/superpowers/specs/2026-12-09-bilan-simple-design.md` (replaces §5.3–5.4 of `docs/superpowers/specs/2026-12-07-phase-5-bilan-design.md`).

## Global Constraints

- French UI, tutoiement; exact copy: « Fait aujourd'hui », « Fait hier », « pas finie », « pas finie · <jour> », « C'est prêt », « Demain est prêt. », « Demain », « Plus tard », « Ajoutée pour demain. », « Ajoutée dans la Boîte. ».
- A repeating task's copies (`templateId !== null`) are never carried: they come back by themselves.
- Carried tasks count once as postponed (`postponedCount + 1`), keep their star only if the target day has room (existing `moveTask` rule).
- A review already validated is never rewritten (`validateReview` rule).
- `npm test`, `npm run lint`, `npm run typecheck` green; prettier clean.

## Review Focus

1. Summary validated by « C'est prêt » counts carried tasks as planned and not done that day (they leave the day only after the summary is taken).
2. Starring a carried task when the next day already has 3 priorities: the task moves, the star is refused with the coach message, the task is not lost from the list.
3. Late review in the morning: carried tasks go to today, heading « Aujourd'hui · … », then « Faire le bilan du jour ».
4. A review validated elsewhere without `plannedAt`: same screen, « C'est prêt » only marks planned.
5. Dropped or deleted future tasks never show in Demain / Plus tard.

---

### Task 1: Data helpers

**Files:** Modify `src/data/tasks.ts`, `src/data/reviews.ts`; Test `src/data/tasks.test.ts`, `src/data/reviews.test.ts`.

**Interfaces — Produces:**

- `listLaterTasks(today: string): Promise<Task[]>` and `useLaterTasks(today)` — tasks with `date > today`, not deleted, not dropped, sorted by date then position.
- `listDoneOn(day: string): Promise<Task[]>` and `useDoneOn(day)` — tasks dated `day` with status done, not deleted, by position.
- `closeDay(day: string, summary: ReviewSummary, next: string): Promise<void>` — moves every `listUndecided(day)` task to `next` with `postponed: true`, then `validateReview(day, summary)` (no-op if one exists), then `markPlanned(day)`.

- [ ] Tests: `listLaterTasks` keeps tomorrow and later, skips today, dropped and deleted, sorts by date; `listDoneOn` returns only done of that day; `closeDay` moves open non-template tasks of the day and older to `next` with `postponedCount 1`, leaves a template copy and a done task, writes one review with the given summary and a `plannedAt`; `closeDay` on an existing review keeps its summary and sets `plannedAt`.
- [ ] Watch them fail, implement, watch them pass, commit `feat: helpers for a one-screen review`.

### Task 2: Demain and Plus tard on Today

**Files:** Create `src/app/LaterBlock.tsx`; Modify `src/app/TodayScreen.tsx`, `src/app/TaskList.tsx` (optional `showDay`), `src/ui/encre/components/TaskCard.tsx` (optional `day?: string` in meta), `src/app/AddTaskSheet.tsx`; Test `src/app/later.test.tsx`.

- [ ] Tests: a task created for tomorrow shows in a closed « Demain (1) » section that opens to list it; a task in 3 days shows in « Plus tard (1) » with its day (« jeudi 10 décembre »); none of the two exist when nothing is planned; adding with the « Demain » chip shows « Ajoutée pour demain. », with « Un jour » shows « Ajoutée dans la Boîte. », with « Aujourd'hui » shows nothing.
- [ ] Implement (`LaterBlock` after `UpcomingBlock`, both sections `defaultOpen={false}`; message as `role="status"` paragraph, reset when the chip changes), pass, commit `feat: show what is planned after today`.

### Task 3: The review on one screen

**Files:** Modify `src/app/ReviewScreen.tsx`, `src/app/PlanTomorrow.tsx` (becomes the « next day » part, no button), `src/ui/app.css`; Rewrite `src/app/review.test.tsx`, `src/app/planTomorrow.test.tsx`.

**Interfaces — Consumes:** `closeDay`, `useDoneOn`, `useUndecided`, `RescheduleSheet` (unchanged), `starTask`, `dropTask`, `moveTask`.

- [ ] Tests (replace the old decide-then-validate ones):
  - the review shows stats, coach, « Fait aujourd'hui (n) » listing done tasks, heading « Demain · mardi 8 décembre », the unfinished task in list « Demain » with « pas finie », an older one with « pas finie · samedi 5 décembre », and an enabled « C'est prêt »;
  - « C'est prêt » moves unfinished tasks to tomorrow (`postponedCount 1`), writes one review with `percent 50` for 1 done / 1 not done and `plannedAt` set, then shows « Demain est prêt. » and the reviewPlanned coach;
  - ✕ « Abandonner : Courses » drops it and it leaves the list;
  - tapping the title opens « Replanifier »; « À trier » sends it to the inbox and the summary still counts it;
  - the star on a carried task moves it to tomorrow as a priority; with 3 priorities already tomorrow, it moves without star and the limit text shows;
  - quick add, « Depuis À trier » one-tap, deadlines and habits of tomorrow (kept from the old file);
  - after midnight the review is still the evening's; yesterday first then today (« Bilan d'hier », heading « Aujourd'hui · mardi 8 décembre », « Faire le bilan du jour »); the Today banner and the `?review=1` link still open it;
  - a review validated without `plannedAt` shows the same screen and « C'est prêt » keeps its summary.
- [ ] Implement, pass, run full suite + lint + typecheck + prettier, commit `feat: the evening review on one screen`.
