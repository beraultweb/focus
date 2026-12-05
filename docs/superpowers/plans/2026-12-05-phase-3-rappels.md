# Focus — Phase 3 (Rappels) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Focus comes to find Evan on his iPhone even when the app is closed. Priorities and tasks with a deadline get reminders that insist more and more; plain tasks with a time, habits and routines get one reminder each. Nothing is sent during quiet hours, and reminders stop as soon as the task is checked.

**Architecture:**
- **Every minute:** a `pg_cron` job calls the Edge Function `send-reminders` through `pg_net`, authenticated by a cron secret.
- **What the function does:** it loads each user's settings and data, and asks a **pure shared module** (`supabase/functions/_shared/`) which reminders are due. It claims each one in `reminder_log` (unique key = no duplicate), then sends it by Web Push (VAPID, `jsr:@negrel/webpush`).
- **Shared with the app:** the same module, imported by Vite, gives the « Prochain rappel » line and the coach message of the moment.
- **Settings:** a new synced table, one row per user.

**Tech Stack:**
- Same as phase 2.
- Deno Edge Functions with `npm:@supabase/supabase-js@2`, `npm:uuid@14` and `jsr:@negrel/webpush` (pin the latest 0.x version at implementation time).
- `pg_cron`, `pg_net` and Supabase Vault.
- No new npm dependency.

**Spec:** `docs/superpowers/specs/2026-12-05-phase-3-rappels-design.md` (it is the authority; it extends `2026-12-03-app-focus-design.md` §5.3, §5.5, §5.6, §5.7, §6).

## Global Constraints

**Carried over from phases 1 and 2:**
- French UI with tutoiement.
- Formats « 13 h 30 », no emoji.
- English code, Conventional Commits with the `Co-Authored-By` line.
- RLS `user_id = auth.uid()` on every table.
- Inputs ≥ 16 px, targets ≥ 44 px.
- One `primary` Button per view.
- Every synced table follows phase 2's common columns and `public.lww()` trigger.

**Defaults** (`DEFAULT_SETTINGS`):
- `timezone` = `Europe/Paris`
- `insistence` = `normal`
- `morning_time` 08:00
- `afternoon_time` 13:30
- `late_afternoon_time` 17:30
- `prep_time` 18:00
- `review_time` 21:00
- `quiet_start` 22:00
- `quiet_end` 07:30

**Time:**
- Every reminder time is computed in `settings.timezone`, never in the machine's timezone (the Edge Function runs in UTC).
- Catch-up window: a reminder is due when its time has passed by **less than 10 minutes** and its key is not in `reminder_log`.
- A reminder inside quiet hours (`[quiet_start, quiet_end)`, which may cross midnight) is dropped, not postponed.

**Push:**
- Notifications only on the iPhone. The « Activer les notifications » button exists only in the installed app (standalone) on an iPhone.
- No action buttons in notifications.
- Payload: `{ title, body, tag: targetId, url: '/?task=<id>' | '/?habit=<id>' }`.

**Secrets:**
- The VAPID private key, the cron secret and the service key never appear in code, chat, logs or GitHub.
- Only `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_VAPID_PUBLIC_KEY` reach the browser.
- The VAPID `subject` is the app URL, never an e-mail.

**Free tier:** about 45 000 invocations per month for 500 000 free.

**Git:**
- One branch per task, stacked; one PR per task.
- Milestone « Phase 3 — Rappels » and one issue. Every PR says `Part of #<issue>`.
- `Closes #<issue>` goes on the PR **based on main** (Task 1), because "Closes" on stacked PRs does not reach main.
- Evan merges from the last PR down to the first.
- Release `v0.3.0` at the end.

## Review Focus

1. **The function runs in UTC, the user lives in `settings.timezone`.**
   - Case: settings `America/New_York`, tests run with TZ Europe/Paris. The morning step must fire at 08:00 New York time.
   - Test: Task 3, `reminders follow the settings timezone, not the machine's`.
2. **Daylight-saving day.**
   - Case: 2027-03-28 in Paris has 23 hours. A deadline at 14:00 gives 08:00, 11:00, 13:00 and 14:00 local, and the following reminder at 16:00 local.
   - Test: Task 3, `steps use local time on the daylight-saving day`.
3. **Quiet hours that cross midnight.**
   - Case 1: quiet 22:00 → 07:30 with `morning_time` 07:00. The morning step is dropped.
   - Case 2: quiet 01:00 → 06:00 (no wrap). A step at 23:00 is kept.
   - Test: Task 3, `quiet hours that cross midnight drop the reminder`.
4. **A recurring occurrence checked or deleted on the phone.**
   - The server's virtual occurrence of the template must not remind it.
   - Test: Task 3, `a done or deleted occurrence stops the template's reminder`.
5. **Two runs overlapping, or a run retried.**
   - The second run must not send again: the claim in `reminder_log` comes before the push.
   - Test: Task 6, `a reminder already claimed by another run is not sent again`.

---

### Task 1: Schema for settings, push subscriptions and the reminder log

**Files:**
- Create:
  - `supabase/migrations/20261206120000_reminders.sql`
  - `supabase/migrations/20261206120100_reminders_cron.sql`
  - `supabase/tests/helpers.ts`
  - `supabase/tests/reminders.test.ts`
- Modify:
  - `supabase/tests/tasks.test.ts` and `supabase/tests/daily_core.test.ts`: use `freshDb` and `asUser` from `helpers.ts`.

**Interfaces:**
- Produces `helpers.ts`:
  - `freshDb(): Promise<PGlite>` applies the shim and every migration except files ending in `_cron.sql`. PGlite has neither `pg_cron` nor `pg_net`; a comment says so.
  - `asUser(db, user)`.
  - Constants `A`, `B`.
- Produces table `settings`:
  - Common synced columns, plus `unique (user_id)`.
  - Columns: `timezone text not null default 'Europe/Paris'`, `insistence text not null default 'normal' check (insistence in ('gentle','normal','kick'))`, `morning_time time not null default '08:00'`, `afternoon_time` '13:30', `late_afternoon_time` '17:30', `prep_time` '18:00', `review_time` '21:00', `quiet_start` '22:00', `quiet_end` '07:30` (all `time not null`).
  - Also: `lww` trigger, 4 RLS policies, `(user_id, updated_at)` index, added to `supabase_realtime`.
- Produces table `push_subscriptions`:
  - Columns: `id uuid primary key default gen_random_uuid()`, `user_id uuid not null default auth.uid()`, `endpoint text not null`, `p256dh text not null`, `auth text not null`, `device_label text`, `created_at timestamptz default now()`, `unique (user_id, endpoint)`.
  - RLS: select, insert, update and delete own.
- Produces table `reminder_log`:
  - Columns: `id bigint generated always as identity`, `user_id uuid not null references auth.users on delete cascade`, `key text not null`, `task_id uuid`, `habit_id uuid`, `routine_id uuid`, `step text not null`, `sent_at timestamptz not null default now()`, `unique (user_id, key)`.
  - RLS: select own; only `select` is granted to `authenticated`, so the function writes with the service key.
- Produces in `_cron.sql`:
  - `create extension if not exists pg_cron; create extension if not exists pg_net;`
  - Job `send-reminders` (`* * * * *`): `net.http_post` to `<project_url>/functions/v1/send-reminders` with header `x-cron-secret`. Both values are read from `vault.decrypted_secrets` (names `project_url`, `cron_secret`); body `{}`; timeout 10 s.
  - Job `purge-reminder-log` (`0 3 * * *`): deletes rows older than 30 days.

- [ ] **Step 1: Write the failing tests** in `reminders.test.ts`:
  - `settings keep the newer write and one row per user`: a second row for the same user with another id → `23505`.
  - `each user only sees their own settings and subscriptions`.
  - `a subscription is saved once per endpoint`: upsert `on conflict (user_id, endpoint)` twice → 1 row.
  - `the app cannot write the reminder log`: insert as `authenticated` → `42501`.
  - `a reminder key is logged once per user`: as the owner role, the second insert → `23505`.
- [ ] **Step 2:** `npx vitest run supabase/tests` → the new tests FAIL; the old ones still pass through `helpers.ts`.
- [ ] **Step 3:** Write both migrations.
- [ ] **Step 4:** `npx vitest run supabase/tests` → PASS. Then `npm test` → green.
- [ ] **Step 5:** Commit `feat: add settings, push subscriptions and the reminder log to the schema`. PR with `Closes #<issue>` (it is based on main).

### Task 2: Shared module foundations (time zones, recurrence, settings)

**Files:**
- Create:
  - `supabase/functions/_shared/time.ts`
  - `supabase/functions/_shared/recurrence.ts`
  - `supabase/functions/_shared/settings.ts`
  - `supabase/functions/_shared/time.test.ts`
- Modify:
  - `src/data/recurrence.ts`: re-exports `isoWeekday`, `occursOn`, `occurrenceId`, `GENERATED_AT` from the shared file and keeps `ensureOccurrences`.
  - `src/lib/format.ts`: re-exports `formatHour` from `time.ts`.
  - `vite.config.ts`: test include adds `supabase/functions/_shared/**/*.test.ts`.
  - `tsconfig.json`: include adds `supabase/functions/_shared`.
  - `eslint.config.js`: add `Deno` as a readonly global for `supabase/functions/**`.

**Interfaces:**
- Rule for every shared file: relative imports end in `.ts` (Deno needs it). The only bare import allowed is `uuid`. No DOM, no Node, no `Deno`.
- Produces in `time.ts`:
  - `zonedDate(at: Date, tz: string): string` ('YYYY-MM-DD').
  - `zonedTime(at: Date, tz: string): string` ('HH:MM').
  - `zonedInstant(date: string, hhmm: string, tz: string): Date`. A wall time in the spring-forward gap moves forward by the gap. An ambiguous time takes its first occurrence.
  - `addDays(date: string, n: number): string` (UTC arithmetic).
  - `formatHour(hhmm)`, moved unchanged from `src/lib/format.ts`.
  - Built with `Intl.DateTimeFormat`, no library.
- Produces in `recurrence.ts`: `isoWeekday`, `occursOn`, `occurrenceId`, `GENERATED_AT`, `FOCUS_NAMESPACE`, moved unchanged.
- Produces in `settings.ts`:
  - `type Insistence = 'gentle' | 'normal' | 'kick'`.
  - `interface ReminderSettings { timezone; insistence; morningTime; afternoonTime; lateAfternoonTime; prepTime; reviewTime; quietStart; quietEnd }`.
  - `DEFAULT_SETTINGS` (values in Global Constraints).
  - `settingsFromRow(r: Record<string, unknown>): ReminderSettings` (snake_case → camelCase; 'HH:MM:SS' → 'HH:MM').
  - `isQuiet(hhmm: string, s: ReminderSettings): boolean`.

- [ ] **Step 1: Write the failing tests** (`time.test.ts`):
  - `zonedInstant and zonedTime round-trip in Paris and New York`.
  - `the spring-forward gap moves 02:30 to 03:30 on 2027-03-28 in Paris`.
  - `zonedDate gives the local day at 23:30 UTC`.
  - `isQuiet handles 22:00 to 07:30 and 01:00 to 06:00`.
  - Phase 2's recurrence tests pass unchanged through the re-export.
- [ ] **Step 2:** `npx vitest run supabase/functions src/data/recurrence.test.ts` → FAIL.
- [ ] **Step 3:** Implement and move the code.
- [ ] **Step 4:** `npm test && npm run lint && npm run typecheck` → green.
- [ ] **Step 5:** Commit `refactor: share time zones, recurrence and settings with the Edge Functions`. PR.

### Task 3: Reminder rules (`plannedReminders`, `dueReminders`)

**Files:**
- Create: `supabase/functions/_shared/reminders.ts`, `supabase/functions/_shared/reminders.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces the input shapes. They are plain fields, independent of `src/data/types.ts`, and `Task`, `Habit`, `Routine` and `HabitLog` must remain assignable to them:
  - `RTask { id; title; date; time; deadlineAt; needsPrep; isPriority; status; recurrence; templateId; createdAt; deletedAt }`
  - `RHabit { id; name; days; reminderTime; routineId; archived; deletedAt }`
  - `RRoutine { id; name; reminderTime; deletedAt }`
  - `RLog { habitId; date; deletedAt }`
  - `ReminderData { settings: ReminderSettings; tasks: RTask[]; habits: RHabit[]; routines: RRoutine[]; logs: RLog[] }`
- Produces `Reminder`:
  - Fields: `{ key: string; kind: 'task' | 'habit' | 'routine'; targetId: string; step: string; nth: number; at: Date; title: string; situation: CoachSituation; deadline: string | null }`.
  - `key` = `${kind}:${targetId}:${day}:${step}`.
  - `deadline` = « avant 14 h » for the text.
  - `CoachSituation` comes from Task 4. Declare the union here first, and Task 4 imports it.
- Produces `plannedReminders(day: string, data: ReminderData): Reminder[]`:
  - Returns every reminder of a local day, sorted by `at`.
  - Steps that are not later than the previous kept step are dropped, then quiet hours are applied.
- Produces `dueReminders(now: Date, data: ReminderData, sentKeys: Set<string>): Reminder[]`: today's planned reminders with `at <= now < at + 10 min` and a key not in `sentKeys`.
- Produces `nextReminder(targetId: string, now: Date, data: ReminderData): Reminder | null`: the first planned reminder of that target after `now`, looking today and the next 7 days.

**Rules** (spec §5.3; one series per task and day, by this precedence; E = the deadline, D = the day):
1. **Deadline day** (`zonedDate(E) = D`):
   - Steps: s1 `morningTime`; s2 `min(afternoonTime, E−3h)`; s2b `E−2h` (kick only); s3 `E−1h`; s4 `E`.
   - After E: `a1`, `a2`, … every 2 h after E, while earlier than `quietStart` (none in gentle).
   - Gentle keeps s1 and s4 only.
   - With `needsPrep`, the day-of steps apply unchanged.
2. **Day before the deadline with `needsPrep`**: the series p1…p4 targets P = `prepTime` on D, with the same offsets and insistence. No reminders after P.
3. **Priority with `date = D`** (no deadline, a later deadline, or a deadline already past):
   - s1 `morningTime`, s2 `afternoonTime`, s3 `lateAfternoonTime`.
   - Gentle keeps s1 and s3.
4. **Day before the deadline, no prep**: one `eve` at `lateAfternoonTime`, situation `eve`, deadline « demain avant 14 h ».
5. **Deadline more than one day ahead, `date = D`**: one `m` at `morningTime` (situation `later`).
6. **Plain task with `date = D` and a `time`**: one `t` at `time`.

**What gets reminded:**
- Only tasks that are open, not deleted, and not a template (`recurrence = null`).
- **Recurring tasks:** each template whose rule occurs on D (anchor = `zonedDate(createdAt, tz)`) gives a virtual occurrence with id `occurrenceId(template, D)`, the template's fields, `date = D`, `isPriority false` and `deadlineAt null`. When a row with that id exists, the real row is used and the virtual one is ignored, whatever the row's status.
- **Habits:** a habit scheduled on D (`days` empty or containing `isoWeekday(D)`), not archived or deleted, with a `reminderTime` and no live log on D → step `h`.
- **Routines:** a routine with a `reminderTime` and at least one such habit not done → step `r`. Its habits whose `reminderTime` equals the routine's are not reminded on their own.

- [ ] **Step 1: Write the failing tests.** Settings are `DEFAULT_SETTINGS` unless stated, and times are local Paris:
  - `a priority with a deadline at 18 h is reminded at 8 h, 13 h 30, 17 h, 18 h and 20 h`, plus 16 h with kick, and only 8 h and 18 h with gentle.
  - `an early deadline drops the steps that would come before earlier ones`: E = 09:00 → 08:00 and 09:00 only.
  - `a priority without a deadline is reminded at 8 h, 13 h 30 and 17 h 30`, and at 8 h and 17 h 30 with gentle.
  - `a priority planned today with a deadline in three days gets the priority series`.
  - `a task due in three days is reminded each planned morning only`.
  - `the day before a deadline brings one reminder at 17 h 30`, with deadline « demain avant 14 h ».
  - `a task to prepare the day before is reminded towards 18 h the day before and keeps its steps on the day`.
  - `a deadline passed yesterday counts as no deadline once the task is replanned`.
  - `a plain task with a time gets one reminder at that time`.
  - `a done, dropped or deleted task gets nothing`.
  - `today's occurrence of a recurring task is reminded even if the app never created it`.
  - `a done or deleted occurrence stops the template's reminder`.
  - `a habit not yet checked is reminded at its time, not on unscheduled days`.
  - `a routine is reminded while one of its habits is not done, without duplicate habit reminders`.
  - `due reminders are those less than 10 minutes late and not yet sent`: 9 minutes late → due; 11 minutes late → not due; key in `sentKeys` → not due.
  - `reminders follow the settings timezone, not the machine's`.
  - `steps use local time on the daylight-saving day`.
  - `quiet hours that cross midnight drop the reminder`.
  - `nextReminder gives the next step of a task, tomorrow when today's are over`.
- [ ] **Step 2:** `npx vitest run supabase/functions` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test && npm run typecheck` → green.
- [ ] **Step 5:** Commit `feat: compute reminder steps, quiet hours and recurring occurrences`. PR.

### Task 4: Coach catalogue and the message of the moment

**Files:**
- Create: `supabase/functions/_shared/coach.ts`, `supabase/functions/_shared/coach.test.ts`

**Interfaces:**
- Consumes: Task 3 `Reminder`, `ReminderData`, `plannedReminders` (for the virtual occurrences).
- Consumes `CoachSituation`, declared in `reminders.ts` (Task 3). Its members:
  - Notification situations: `'step1' | 'step2' | 'step2b' | 'step3' | 'step4' | 'after' | 'priority1' | 'priority2' | 'priority3' | 'later' | 'eve' | 'prep' | 'prepLast' | 'simple' | 'habit' | 'routine'`.
  - Moment situations: `'momentDeadline' | 'momentPriorityLate' | 'momentStreak' | 'momentMorning' | 'momentBravo'`.
- Produces `CATALOG: Record<CoachSituation, readonly string[]>`:
  - At least 3 variants each, in French with tutoiement, Encre tone (demanding but kind, never guilt).
  - The tone rises from `step1` to `after`.
  - `{deadline}` may appear only in deadline situations.
- Produces `coachText(situation: CoachSituation, seed: string, nth: number, params?: { deadline?: string }): string`: picks `variants[(hash(seed) + nth) % length]`.
  - For a notification, `seed` = `${targetId}:${day}`. Consecutive steps of one series (`nth` = rank in the series) never repeat a variant.
  - For the moment, `seed` = the day.
- Produces `coachOfMoment(now: Date, s: ReminderSettings, input: { priorities: Array<{ title; deadlineAt: string | null; done: boolean }>; habits: Array<{ name; streak: number; done: boolean }> }): { situation; text; tone: 'calm' | 'insist' } | null`.
  - First match wins, in this order:
    1. an open priority whose deadline is less than 3 h away (insist);
    2. an open priority after `afternoonTime` (insist);
    3. a habit with a streak ≥ 3, not done, after `lateAfternoonTime` (insist);
    4. before `afternoonTime` with open priorities (calm);
    5. every priority done, with at least one (calm).
  - Otherwise `null`.
- Changes `Reminder` (Task 3): it gains `body: string`, filled by `coachText`.

- [ ] **Step 1: Write the failing tests:**
  - `every situation has at least three variants and no "tu dois"`.
  - `two steps in a row never get the same text`.
  - `the same seed gives the same text`.
  - `the moment message follows the spec order` (one case per rule, plus `null`).
  - `deadline placeholders are filled`.
- [ ] **Step 2:** `npx vitest run supabase/functions` → FAIL.
- [ ] **Step 3:** Implement and write the texts.
- [ ] **Step 4:** `npm test` → green.
- [ ] **Step 5:** Commit `feat: add the coach catalogue and the message of the moment`. PR.

### Task 5: Synced settings and Réglages > Rappels

**Files:**
- Create: `src/data/settings.ts`, `src/data/settings.test.ts`
- Modify:
  - `src/data/types.ts`: `SyncedTable` adds `'settings'`; add `interface Settings extends Synced, ReminderSettings {}`.
  - `src/data/db.ts`: `version(3)` adds `settings: 'id'`.
  - `src/sync/tables.ts`: entry `settings`; `TABLE_ORDER` starts with `'settings'`.
  - `src/app/SettingsSheet.tsx`, `src/app/settings.test.tsx`, `src/App.tsx`.

**Interfaces:**
- Consumes: Task 2 `DEFAULT_SETTINGS` and `settingsFromRow`.
- Produces in `settings.ts`:
  - `SETTINGS_NAMESPACE`, a fixed UUID constant.
  - `settingsId(userId: string): string` = `uuidv5(userId, SETTINGS_NAMESPACE)`.
  - `useSettings(): ReminderSettings`: the stored row merged over the defaults.
  - `updateSettings(patch: Partial<ReminderSettings>): Promise<void>`:
    - creates the row on first write (id from `localStorage['focus.lastUserId']`; in demo mode `'demo'`);
    - its timezone is `Intl.DateTimeFormat().resolvedOptions().timeZone`;
    - otherwise it patches the existing row.
  - `syncTimezone(): Promise<void>`: when the device's zone differs from the stored one, it writes the new zone (Evan's reminders follow his phone). `App` calls it after sign-in.
- Réglages gets a « Rappels » section, below Apparence:
  - Insistance: `SegmentedControl` with Doux · Normal · Coup de pied.
  - `<input type="time">` fields: « Matin », « Après-midi », « Fin d'après-midi », « La veille, préparer avant », « Bilan du soir », « Silence de » and « à ».
  - The time zone as text.
  - Every change saves at once.
  - The notifications row comes in Task 7.

- [ ] **Step 1: Write the failing tests:**
  - `settings default to 8 h, 13 h 30, 17 h 30, 18 h, 21 h, silence 22 h – 7 h 30, Normal`.
  - `the first change creates one row with the user's deterministic id`.
  - `a settings row from the server replaces the local one` (applyRemote through `TABLES`).
  - `choosing "Coup de pied" saves the insistence` (UI).
  - `syncTimezone writes the device's zone when it changed`.
- [ ] **Step 2:** `npx vitest run src` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test && npm run lint && npm run typecheck` → green. Browser check of Réglages at 375 px, in light and dark.
- [ ] **Step 5:** Commit `feat: sync reminder settings and edit them in Réglages`. PR.

### Task 6: Edge Functions, cron wiring and the secrets script

**Files:**
- Create:
  - `supabase/functions/_shared/run.ts`, `supabase/functions/_shared/run.test.ts`
  - `supabase/functions/_shared/store.ts` (Deno, supabase-js)
  - `supabase/functions/_shared/webpush.ts` (Deno, negrel)
  - `supabase/functions/send-reminders/index.ts`, `supabase/functions/send-reminders/deno.json`
  - `supabase/functions/push-test/index.ts`, `supabase/functions/push-test/deno.json`
  - `scripts/setup-push.ts`, `scripts/setup-push.test.ts`
- Modify:
  - `package.json`: script `"setup:push": "node --experimental-strip-types scripts/setup-push.ts"`.
  - `.env.example`: adds `VITE_VAPID_PUBLIC_KEY=`.
  - `.github/workflows/ci.yml`: a `functions` job with `denoland/setup-deno@v2` that runs `deno check index.ts` in each function folder.
  - `tsconfig.json`: exclude `store.ts`, `webpush.ts` and the `index.ts` files (Deno only).

**Interfaces:**
- Consumes: Task 3 `dueReminders` and Task 4 `coachText` (through `Reminder.body`).
- Produces in `run.ts` (pure, tested with fakes):
  - `PushSub { id; endpoint; p256dh; auth }`.
  - `PushPayload { title; body; tag; url }`.
  - `ReminderStore`:
    - `usersWithSubscriptions(): Promise<string[]>`
    - `loadUser(userId, now): Promise<{ data: ReminderData; sentKeys: Set<string>; subs: PushSub[] }>`
    - `claim(userId, r: Reminder): Promise<boolean>`: inserts into `reminder_log`; returns false on a `23505` conflict.
    - `deleteSubscription(id): Promise<void>`
  - `PushSender { send(sub: PushSub, p: PushPayload): Promise<'ok' | 'gone' | 'error'> }`.
  - `runReminders(now: Date, store, sender): Promise<{ sent: number; gone: number; errors: number }>`:
    - for each user and each due reminder: claim, then send to every subscription;
    - `'gone'` deletes the subscription;
    - errors are counted, not retried (at most once);
    - one user's failure does not stop the others.
- What `store.ts` loads per user:
  - the settings row, or `DEFAULT_SETTINGS`;
  - tasks with `date` in [today − 1, today + 1], whatever their status or deletion (so occurrences suppress templates);
  - open tasks with `deadline_at` in [now − 1 day, now + 3 days];
  - live templates;
  - live habits and routines;
  - today's habit logs;
  - today's `reminder_log` keys;
  - subscriptions.
  - It uses `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, which Supabase provides.
- `webpush.ts`:
  - `createSender(vapidKeysJson: string, subject: string): Promise<PushSender>`.
  - It maps a 404 or 410 response to `'gone'`.
- `send-reminders/index.ts`:
  - Refuses with 401 unless the `x-cron-secret` header equals `Deno.env.get('CRON_SECRET')`.
  - Runs `runReminders`, returns the counts as JSON, and logs no payload content.
  - Env: `VAPID_KEYS`, `APP_URL`, `CRON_SECRET`.
  - Deployed with `--no-verify-jwt`.
- `push-test/index.ts`:
  - JWT verified; the user comes from `auth.getUser()`.
  - Sends `{ title: 'Focus', body: 'Notification de test : si tu lis ceci, les rappels marchent.', tag: 'test', url: '/' }` to that user's subscriptions.
  - Returns `{ sent }`.
- `scripts/setup-push.ts`:
  1. Asks for the app URL.
  2. Generates a P-256 key pair (`crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })`, exported as JWK `{ publicKey, privateKey }`) and a 32-byte random cron secret.
  3. Writes `VAPID_KEYS`, `CRON_SECRET` and `APP_URL` to a mode-600 temp file, runs `npx supabase secrets set --env-file <file>`, then deletes the file.
  4. Writes `VITE_VAPID_PUBLIC_KEY` into `.env.local` and prints it (it is public).
  5. Copies the cron secret with `pbcopy` without printing it, waits for Entrée, then empties the clipboard.
  - Pure helpers are exported for tests: `vapidPublicKeyFromJwk(jwk): string` (base64url of `0x04 || x || y`) and `secretsEnv(values): string`.

- [ ] **Step 1: Write the failing tests:**
  - `run.test.ts`:
    - `a due reminder is claimed, then sent to every subscription`.
    - `a reminder already claimed by another run is not sent again`.
    - `a gone subscription is deleted`.
    - `one user's error does not stop the others`.
  - `setup-push.test.ts`:
    - `the public key is 65 bytes starting with 0x04, in base64url`.
    - `secretsEnv writes VAPID_KEYS, CRON_SECRET and APP_URL, the JSON value single-quoted on one line`.
- [ ] **Step 2:** `npx vitest run supabase/functions scripts` → FAIL.
- [ ] **Step 3:** Implement. Pin the `@negrel/webpush` version in both `deno.json` files.
- [ ] **Step 4:**
  - `npm test && npm run lint && npm run typecheck` → green.
  - Run `deno check index.ts` in each function folder → no error.
  - `git grep -nE "PRIVATE KEY|\"d\":" -- supabase scripts` → no match (no key material committed).
- [ ] **Step 5:** Commit `feat: send due reminders by web push every minute`. PR.

### Task 7: Push in the app (service worker, enable, test, open the task)

**Files:**
- Create:
  - `src/push/device.ts`, `src/push/push.ts`, `src/push/swHandlers.ts`, `src/push/openLinks.ts`
  - `src/app/PushCard.tsx`
  - `src/push/push.test.ts`, `src/app/push.test.tsx`
- Modify: `src/sw.ts`, `src/app/SettingsSheet.tsx`, `src/app/TodayScreen.tsx`, `src/app/Shell.tsx`, `src/App.tsx`

**Interfaces:**
- Consumes: Task 1 table `push_subscriptions`; Task 6 function `push-test`.
- Produces in `device.ts`:
  - `isIphone(): boolean`: `/iPhone/` in `navigator.userAgent`.
  - `isStandalone(): boolean`: `matchMedia('(display-mode: standalone)')` or `navigator.standalone`.
  - `canEnablePush(): boolean`: `isIphone() && isStandalone() && 'PushManager' in window`.
- Produces in `push.ts`:
  - `pushState(): Promise<'unsupported' | 'off' | 'denied' | 'on'>`.
  - `enablePush(): Promise<'on' | 'denied' | 'error'>`:
    - must be called from the click handler;
    - `Notification.requestPermission`, then `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` from `VITE_VAPID_PUBLIC_KEY`;
    - then upserts `push_subscriptions` on `(user_id, endpoint)` with `device_label 'iPhone'`.
  - `refreshPushSubscription(): Promise<void>`: at start, re-upserts an existing subscription.
  - `sendTestPush(): Promise<boolean>`: `supabase.functions.invoke('push-test')`.
- Produces in `swHandlers.ts`:
  - `notificationFromPush(data: unknown): { title: string; options: NotificationOptions }`. Fields: `body`, `tag`, `data.url`, `icon '/pwa-192x192.png'`. Bad JSON gives `{ title: 'Focus', body: 'Ouvre Focus.' }`.
  - `openFromNotification(clients: Clients, url: string): Promise<void>`: when a window exists, it gets a `postMessage({ type: 'open', url })` and is focused; otherwise `openWindow(url)`.
  - `sw.ts` wires `push` and `notificationclick` to these.
- Produces in `openLinks.ts`: `useOpenLinks(onTask: (id: string) => void, onHabit: (id: string) => void): void`.
  - Reads `?task=` or `?habit=` at start, then removes them with `history.replaceState`.
  - Listens to service-worker `open` messages.
  - `Shell` uses it to open `TaskSheet` or `HabitSheet` (and switches to the right tab).
- `PushCard` on Today:
  - Shown when `canEnablePush()` and the state is `'off'` and `localStorage['focus.pushCardHidden']` is not set.
  - A calm `CoachMessage`: « Active les rappels pour que je puisse te relancer. », with actions « Activer les rappels » and « Plus tard » (hides it).
- Réglages > Rappels, « Notifications » row:
  - When `canEnablePush()`: the state (« Activées » / « Refusées : autorise Focus dans Réglages iOS > Notifications » / « Pas encore activées ») with the button, plus « Envoyer une notification de test » when on (result: « Envoyée. » or « Échec de l'envoi. »).
  - Otherwise: « Les rappels arrivent sur l'iPhone, dans l'app installée. »

- [ ] **Step 1: Write the failing tests:**
  - `the notifications button only shows in the installed app on iPhone` (desktop Safari, iPhone Safari and iPhone standalone).
  - `enabling saves the subscription once` (fake PushManager and fake supabase).
  - `a refused permission explains how to allow it in iOS settings`.
  - `a push message becomes a notification that opens the task` (`notificationFromPush` and `openFromNotification` with fake clients).
  - `opening /?task=<id> opens that task's sheet and cleans the address`.
  - `"Plus tard" hides the card for good`.
- [ ] **Step 2:** `npx vitest run src` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test && npm run lint && npm run typecheck && npm run build && npm run check:pwa` → green.
- [ ] **Step 5:** Commit `feat: enable push on iPhone and open the task from a notification`. PR.

### Task 8: iPhone install guide, next reminder and coach of the moment

**Files:**
- Create: `src/app/InstallGuide.tsx`, `src/app/MomentCoach.tsx`, `src/app/phase3.test.tsx`
- Modify:
  - `src/App.tsx`: the guide comes before `SignIn`.
  - `src/app/TaskSheet.tsx`.
  - `src/app/TodayScreen.tsx`.
  - `src/lib/useToday.ts`: adds `useNow(): Date`, ticking each minute and re-read on `visibilitychange`.
  - `src/lib/format.ts`: adds `formatNextReminder`.

**Interfaces:**
- Consumes: Task 3 `nextReminder`, Task 4 `coachOfMoment`, Task 5 `useSettings`, Task 7 `isIphone` and `isStandalone`.
- `InstallGuide`:
  - Shown when `isIphone() && !isStandalone()` and `localStorage['focus.installGuideSkipped']` is not set.
  - Title « Installe Focus sur ton iPhone ».
  - Three numbered steps: « Touche Partager », « Choisis Sur l'écran d'accueil », « Touche Ajouter ».
  - A line saying the reminders only work from the icon.
  - « Continuer dans Safari » (ghost) sets the flag.
- `formatNextReminder(at: Date | null, now: Date, tz: string): string`:
  - « Prochain rappel : aujourd'hui 13 h 30 », « demain 8 h », « jeu. 8 h ».
  - « Pas de rappel prévu » when `null`.
  - Shown under the date fields of `TaskSheet`, hidden in template mode.
- `MomentCoach`:
  - Renders `coachOfMoment(useNow(), settings, …)` built from today's priorities and `useDayHabits`.
  - Placed right after the priorities.
  - Hidden while the refused-priority message shows (only one coach message at a time).

- [ ] **Step 1: Write the failing tests:**
  - `Safari on iPhone shows the install guide until "Continuer dans Safari"`.
  - `the guide never shows on a computer or in the installed app`.
  - `the task sheet shows the next reminder` (priority with a deadline at 18 h, now 14:00 → « Prochain rappel : aujourd'hui 17 h »).
  - `Today shows one coach message, the refused priority first`.
- [ ] **Step 2:** `npx vitest run src` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → green. Browser check of `?demo` at 375 px (iPhone user agent through `resize_window` mobile) and 1280 px, in light and dark.
- [ ] **Step 5:** Commit `feat: guide the iPhone install, show the next reminder and the coach of the moment`. PR.

### Task 9: Guide, README and release

**Files:**
- Modify:
  - `docs/guides/deploiement.md`: new section « Rappels sur l'iPhone ».
  - `README.md`: phase 3 marked Done.
  - `package.json`: version `0.3.0`.

**Guide steps (spec §5.7), in plain French with what Evan should see:**
1. `npx supabase db push --remote` from the project folder.
2. `npm run setup:push`.
3. In the Supabase dashboard, Vault: add `cron_secret` (paste, then Entrée in the terminal) and `project_url`.
4. `npx supabase functions deploy send-reminders --no-verify-jwt` and `npx supabase functions deploy push-test`.
5. In Vercel, `VITE_VAPID_PUBLIC_KEY` for Production and Preview, then redeploy.
6. On the iPhone: install the app, activate the notifications, send the test notification.
7. How to check the cron: Integrations → Cron → job history.

- [ ] **Step 1:** Write the guide, the README and the version.
- [ ] **Step 2:** `npm test && npm run lint && npm run typecheck && npm run build && npm run check:pwa` → green.
- [ ] **Step 3:** Commit `docs: guide the reminders setup and release 0.3.0`. PR.
- [ ] **Step 4:** Whole-branch review (fresh reviewer, most capable model), one fix pass, then show Evan the app running.
- [ ] **Step 5:** **[Evan]**
  - Merges the PRs.
  - Follows the guide.
  - Checks on the iPhone: a priority with a deadline within the hour (hours moved closer in Réglages) gets its steps, the notification opens the task, nothing more comes once it is checked, nothing comes during quiet hours.
- [ ] **Step 6:** `gh release create v0.3.0 --generate-notes --title "Phase 3 — Rappels"`.
