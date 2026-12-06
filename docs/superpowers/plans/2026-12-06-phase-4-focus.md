# Focus — Phase 4 (Focus) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Evan launches a focus session on one or more tasks: a timer with a coach message, his iPhone goes into a Concentration mode with his playlist, Chrome on his computers blocks his distraction sites (with a 10-second braked exit), a pause can't last more than 5 minutes, and today's focus time shows in the app.

**Architecture:**

- **One synced table** `focus_sessions` (same sync as tasks). Its real state is **computed from timestamps** by a pure shared function `focusState(session, now)` in `supabase/functions/_shared/focus.ts`, used by the app, the extension's server function and the reminder cron. No timer anywhere decides anything.
- **Chrome extension** (`extension/`, Manifest V3) polls a new Edge Function `focus-status` every 30 s with a per-computer token (hash in a new online-only table `extension_tokens`), and applies `declarativeNetRequest` rules that expire at the phase end it was told.
- **Notifications** (end of focus, auto-resume after a 5-min pause, end of break) ride the existing minute cron `send-reminders`.
- **iPhone**: the app opens `shortcuts://run-shortcut?...`; the Shortcut (built by Evan from a guide) turns the Concentration mode on and plays his Apple Music playlist.

**Tech Stack:** same as phase 3. New dev dependency: `@types/chrome`. Extension built by a second Vite config. No runtime dependency added.

**Spec:** `docs/superpowers/specs/2026-12-06-phase-4-focus-design.md` (the authority; it extends `2026-12-03-app-focus-design.md` §5.5, §5.8, §6 and builds on the phase 3 design).

## Global Constraints

**Carried over:** French UI with tutoiement; formats « 13 h 30 », no emoji; English code; Conventional Commits ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; RLS `user_id = auth.uid()` on every table; explicit grants to `authenticated` **and** `service_role` (this project gives `service_role` no default grants); inputs ≥ 16 px, targets ≥ 44 px; one `primary` Button per view; synced tables use the common columns and `public.lww()`.

**Durations:** presets 25/5, 50/10, 90/15 and « Perso ». `planned_min` 5–180, `break_min` 0–30. Custom defaults `custom_focus_min` 40, `custom_break_min` 8.

**Pause:** `PAUSE_MAX_MS = 5 * 60_000`. A pause older than that **is** a resumed session (`ends_at + 5 min`), whatever the stored row says.

**Blocked sites default:** `youtube.com, instagram.com, tiktok.com, x.com, twitter.com, reddit.com, facebook.com, netflix.com, twitch.tv`. Subdomains are blocked with their domain.

**Braked exit:** the « J'en ai besoin pour bosser » button enables after **10 s**; the domain is then allowed until the end of **that session** on **that computer** (kept in `chrome.storage.local`, never on the server).

**Extension safety (anti-goal n°1):** rules are only ever derived from a status whose `phaseEndsAt` is in the future; an alarm at `phaseEndsAt` re-polls; a `401` lifts everything at once; a network failure keeps the last status **only until its `phaseEndsAt`** (Ruling, see below), never longer. No status → no rules.

**Notifications:** focus notifications ignore quiet hours; payload `{ title: 'Focus', body, tag: 'focus', url: '/?focus=1' }`; same catch-up window (`CATCH_UP_MS`, 10 min) and `reminder_log` claim as phase 3, key `focus:<sessionId>:<event>:<ISO time>`.

**Secrets:** the extension token is 32 random bytes (base64url), shown once; only its SHA-256 (hex) is stored. No secret in code, chat, logs or GitHub.

**Free tier:** extension polling ≤ ~86 000 invocations/month per always-on computer, plus phase 3's ~45 000; under 500 000.

**Git:** work on branch `feat/phase-4-focus`, cut from `docs/phase-4-focus-design`. Open the phase issue « Phase 4 — Focus » and milestone before Task 1; the final PR to `main` carries `Closes #<issue>`. Production changes (`db push`, function deploys) need Evan's explicit yes; run them from the project folder.

**Ruling (plan vs spec §5.4):** the spec says the extension lifts blocking « si le serveur est injoignable ». Lifting at the first failed poll would make « couper le Wi-Fi » an escape and would flicker on a bad connection; keeping the last status until its own `phaseEndsAt` satisfies the anti-goal (never stuck after the session) without that hole. The token travels in an `x-focus-token` header instead of `Authorization`, so the Supabase gateway never tries to read it as a JWT.

## Review Focus

1. **A pause left running with every device closed** (Evan pauses, pockets the phone): after 5 min the session must be « focus » again everywhere, ending exactly 5 min later than planned, Chrome blocking again within 30 s, and one « C'est reparti » notification. Tests: Task 2 `focusState`, Task 4 `settleFocus`, Task 7 `dueFocusReminders`, Task 8 `blockingRules`.
2. **Chrome offline, token unlinked, or computer asleep through the end:** blocking never outlives the session. Tests: Task 8 « expired status gives no rules », « 401 clears », « failure keeps the last status only until its end ».
3. **Two sessions** (started on the iPhone while the Mac had one, synced later): the app and the server agree on one current session, the latest `started_at`. Tests: Task 4 `currentFocus`, Task 7 store selection.
4. **Blocked site typed as a URL** (`https://www.YouTube.com/watch?v=…`, `m.youtube.com`, `youtube.com/`): stored as `youtube.com`; `m.youtube.com` is blocked; junk (`hello`, empty) refused. Tests: Task 2 `siteDomain`, Task 8 rules.
5. **Custom break of 0 min:** no zero-length break phase, no « Pause finie » notification, straight to « Qu'as-tu accompli ? » then the end screen. Tests: Task 2, Task 7.

---

### Task 1: Schema — focus sessions, focus settings, extension tokens

**Files:**

- Create: `supabase/migrations/20261207120000_focus.sql`
- Test: `supabase/tests/focus.test.ts` (uses `freshDb`, `asUser`, `A`, `B` from `supabase/tests/helpers.ts`)
- Modify: `supabase/tests/supabase-shim.sql` only if a stand-in is missing

**Interfaces:**

- Produces: `public.focus_sessions` (common columns + `task_ids uuid[] not null check (cardinality(task_ids) >= 1)`, `planned_min int check 5..180`, `break_min int check 0..30`, `started_at timestamptz`, `ends_at timestamptz`, `paused_at timestamptz null`, `focus_s int not null default 0 check >= 0`, `status text check in ('running','paused','done','stopped')`, `outcome_note text null check length ≤ 2000`), `lww` trigger, index `(user_id, updated_at)`, RLS own rows, grants `authenticated` select/insert/update/delete, `service_role` select.
- Produces: `public.settings` new columns `blocked_sites text[] not null default '{youtube.com,…,twitch.tv}'`, `ios_shortcut_name text not null default 'Focus' check length 1..60`, `custom_focus_min int not null default 40 check 5..180`, `custom_break_min int not null default 8 check 0..30`.
- Produces: `public.extension_tokens (id uuid pk default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, token_hash text not null unique, label text not null check length 1..40, created_at timestamptz not null default now(), last_seen_at timestamptz null)`; RLS own rows for select/insert/delete (no update policy); grants `authenticated` select, insert, delete; `service_role` select, update (`last_seen_at`).

- [ ] **Step 1: Write the failing tests** in `supabase/tests/focus.test.ts` (`// @vitest-environment node`):
  - `focus sessions are private to their owner` — A inserts a session; as B, `select` returns 0 rows and `update` changes 0 rows.
  - `focus sessions keep the newer write` — two upserts of the same id, the older `client_updated_at` second; the newer `status` stays.
  - `focus session values are checked` — `planned_min` 4 and 181, `break_min` 31, `status 'over'`, empty `task_ids` each fail with code `23514`.
  - `settings get the focus defaults` — a settings row inserted with only required columns has `ios_shortcut_name = 'Focus'`, `custom_focus_min = 40`, `custom_break_min = 8`, and `blocked_sites` equal to the 9 default domains in order.
  - `extension tokens are private, unique, and readable by the service role` — A inserts `{token_hash:'h1', label:'Mac'}`; B sees 0 rows; A inserting `'h1'` again fails `23505`; A cannot `update` its label (0 rows or `42501`); as `service_role`, `select` finds it and `update last_seen_at` succeeds.
- [ ] **Step 2: Run** `npx vitest run supabase/tests/focus.test.ts` — Expected: FAIL (relation `focus_sessions` does not exist).
- [ ] **Step 3: Write the migration** following `20261206120000_reminders.sql` and `20261206130000_service_role_grants.sql` for policy, trigger and grant style.
- [ ] **Step 4: Run** `npx vitest run supabase/tests` — Expected: PASS, earlier schema tests still green.
- [ ] **Step 5: Commit** `feat: focus sessions, focus settings and extension tokens schema`.

### Task 2: Shared focus rules (`_shared/focus.ts`) and focus settings

**Files:**

- Create: `supabase/functions/_shared/focus.ts`, `supabase/functions/_shared/focus.test.ts`
- Modify: `supabase/functions/_shared/settings.ts` (+ its tests if present, else `src/data/settings.test.ts`)

**Interfaces:**

- Produces in `focus.ts`:
  - `type FocusStatus = 'running' | 'paused' | 'done' | 'stopped'`
  - `interface FocusSessionCore { id: string; taskIds: string[]; plannedMin: number; breakMin: number; startedAt: string; endsAt: string; pausedAt: string | null; focusS: number; status: FocusStatus; outcomeNote: string | null; deletedAt: string | null }`
  - `const PAUSE_MAX_MS = 300_000`
  - `type FocusPhase = 'focus' | 'paused' | 'break' | 'over'`
  - `interface FocusState { phase: FocusPhase; phaseEndsAt: Date | null; remainingS: number; focusEndsAt: Date; needsOutcome: boolean; autoResumed: boolean }` — `remainingS` is the focus time left (frozen while paused); `needsOutcome` is true when the focus time is over and `status` is still `running`/`paused`.
  - `focusState(s: FocusSessionCore, now: Date): FocusState`
  - `focusDoneS(s: FocusSessionCore, now: Date): number` — seconds of focus done: `plannedMin*60 - max(0, remaining)` for open sessions, `focusS` for `done`/`stopped`.
  - `siteDomain(input: string): string | null` — lower-case host without `www.`, port, path; `null` when there is no dot or it isn't a host.
  - `DEFAULT_BLOCKED_SITES: readonly string[]` (the 9 domains of Global Constraints).
  - `makeLinkCode(projectUrl: string, token: string): string` → `focus.<base64url(projectUrl)>.<token>`; `parseLinkCode(code: string): { projectUrl: string; token: string } | null` (trims spaces and newlines).
  - `tokenHash(token: string): Promise<string>` — SHA-256 hex via `crypto.subtle` (works in Vite, Deno and the extension).
- Produces in `settings.ts`: `ReminderSettings` gains `blockedSites: string[]`, `iosShortcutName: string`, `customFocusMin: number`, `customBreakMin: number`; `DEFAULT_SETTINGS` gets the Global Constraints defaults; `settingsFromRow` reads `blocked_sites`, `ios_shortcut_name`, `custom_focus_min`, `custom_break_min` (ignores wrong types, keeps defaults).

State table `focusState` must satisfy (with `E = endsAt`, `B = breakMin`):

| stored                   | now                    | phase                        | phaseEndsAt            |
| ------------------------ | ---------------------- | ---------------------------- | ---------------------- |
| running                  | < E                    | focus                        | E                      |
| running                  | E ≤ now < E+B (B>0)    | break                        | E+B                    |
| running                  | ≥ E+B, or ≥ E with B=0 | over                         | null                   |
| paused                   | < pausedAt+5 min       | paused                       | pausedAt+5 min         |
| paused                   | ≥ pausedAt+5 min       | as running with E' = E+5 min | — (`autoResumed` true) |
| done                     | < E+B                  | break                        | E+B                    |
| done / stopped / deleted | otherwise              | over                         | null                   |

- [ ] **Step 1: Write the failing tests** in `focus.test.ts`, one per row above (named after the case, e.g. `a pause older than 5 minutes is a resumed session ending 5 minutes later`), plus: `remaining time is frozen during a pause`; `a break of 0 minutes goes straight to over and asks for the outcome`; `focusDoneS counts the time done, pauses excluded` (start 10:00, 25 min, paused 10:10–10:13, now 10:20 → 17 min = 1020 s); `siteDomain normalizes URLs` (`https://www.YouTube.com/watch?v=1` → `youtube.com`, `m.youtube.com` → `m.youtube.com`, `youtube.com/` → `youtube.com`, `hello` → null, `''` → null); `a link code round-trips` and `a pasted code with spaces and newlines still parses`, `garbage gives null`; `tokenHash is the hex SHA-256` (`'abc'` → `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`).
      In the settings tests: `focus settings come from the row` and `missing focus columns fall back to the defaults`.
- [ ] **Step 2: Run** `npx vitest run supabase/functions/_shared` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `focus.ts` and the settings changes. `focusState` resolves an expired pause first (substituting `E' = E + PAUSE_MAX_MS`), then applies the running rules.
- [ ] **Step 4: Run** `npx vitest run supabase/functions/_shared src/data` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: shared focus session rules and focus settings`.

### Task 3: Coach words for focus

**Files:**

- Modify: `supabase/functions/_shared/reminders.ts` (`CoachSituation` union), `supabase/functions/_shared/coach.ts`, `supabase/functions/_shared/coach.test.ts`

**Interfaces:**

- Consumes: `FocusState`, `FocusSessionCore` (Task 2).
- Produces: situations `'focusStart' | 'focusHalf' | 'focusLast' | 'focusPaused' | 'focusBreak' | 'focusEnd' | 'focusResume' | 'focusBreakEnd' | 'focusOutcome'`, each with ≥ 3 variants in `CATALOG` (Encre tone, tutoiement, `{title}` allowed); `focusCoach(state: FocusState, s: FocusSessionCore, now: Date): string` — `focus` phase: `focusLast` when `remainingS ≤ 300`, else `focusHalf` when at least half is done, else `focusStart`; `paused` → `focusPaused`; `break` → `focusBreak`; `over` → `focusOutcome`. Seed = session id + situation, so the text is stable within a phase and differs between sessions.

- [ ] **Step 1: Failing tests:** `the focus coach follows the session` (start, half, last 5 min, paused, break each give a text from the matching catalogue entry); `a phase keeps the same words for the whole phase` (two `now` values within `focusStart` give the same text); every new situation has ≥ 3 variants and no emoji (extend the existing catalogue checks).
- [ ] **Step 2: Run** `npx vitest run supabase/functions/_shared/coach.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** the catalogue entries and `focusCoach`.
- [ ] **Step 4: Run** the same — Expected: PASS.
- [ ] **Step 5: Commit** `feat: coach words for focus sessions`.

### Task 4: Focus sessions on the device (Dexie, sync, data module)

**Files:**

- Modify: `src/data/types.ts` (`SyncedTable` += `'focus_sessions'`; `FocusSession extends Synced, FocusSessionCore`), `src/data/db.ts` (version 4: `focusSessions: 'id, startedAt, status'`), `src/sync/tables.ts` (`TABLES.focus_sessions`, settings `toRow` gains the 4 columns, `TABLE_ORDER` ends with `'focus_sessions'`), `src/data/tasks.ts` (`completeTask(id: string): Promise<void>` — sets `done` if open, no-op otherwise)
- Create: `src/data/focus.ts`, `src/data/focus.test.ts`
- Test: extend `src/sync/sync.test.ts` for the mapping

**Interfaces:**

- Consumes: Task 2 (`focusState`, `focusDoneS`, `PAUSE_MAX_MS`).
- Produces in `src/data/focus.ts`:
  - `startFocus(input: { taskIds: string[]; plannedMin: number; breakMin: number }, now?: Date): Promise<FocusSession>` — stops (as `stopFocus`) every other open session first.
  - `pauseFocus(id: string, now?: Date): Promise<void>` — only from phase `focus`.
  - `resumeFocus(id: string, now?: Date): Promise<void>` — `endsAt += min(now - pausedAt, PAUSE_MAX_MS)`, `pausedAt = null`, `status = 'running'`.
  - `settleFocus(id: string, now?: Date): Promise<void>` — writes an auto-resume (`endsAt += PAUSE_MAX_MS`) when the pause expired; no write otherwise.
  - `stopFocus(id: string, now?: Date): Promise<void>` — `focusS = focusDoneS`, `status = 'stopped'`, `pausedAt = null`.
  - `finishFocus(id: string, outcome: { doneTaskIds: string[]; note: string | null }): Promise<void>` — `completeTask` each, `focusS = plannedMin*60`, `status = 'done'`, `outcomeNote`.
  - `currentFocus(sessions: FocusSession[], now: Date): FocusSession | null` — not deleted, latest `startedAt`, and (`phase !== 'over'` or `needsOutcome`).
  - `useCurrentFocus(now: Date): FocusSession | null | undefined` (live query + `currentFocus`).
  - `focusMinutesOn(day: string, sessions: FocusSession[], now: Date): number` — sum of `focusDoneS` of sessions whose `startedAt` is on `day` (local), rounded down to minutes; `useFocusMinutes(day, now)`.

- [ ] **Step 1: Failing tests** in `src/data/focus.test.ts` (fake-indexeddb, explicit `now` dates): `starting a session stops the one in progress`; `a pause then resume pushes the end by the pause length`; `a resume after 8 minutes only pushes the end by 5`; `settleFocus writes the automatic resume once` (second call no write: `clientUpdatedAt` unchanged); `stopping keeps the time done`; `finishing marks the ticked tasks done and keeps the note`; `the current session is the latest one started` (two open sessions from two devices); `an ended session that still needs its outcome is current`; `focus minutes of the day add up, pauses excluded`. In `sync.test.ts`: `focus sessions map to and from the server row` and `focus settings travel with the settings row`.
- [ ] **Step 2: Run** `npx vitest run src/data/focus.test.ts src/sync` — Expected: FAIL.
- [ ] **Step 3: Implement.** Writes go through `saveRow`/`patchRow` (outbox) like tasks.
- [ ] **Step 4: Run** `npm test` — Expected: all PASS.
- [ ] **Step 5: Commit** `feat: focus sessions on the device and in sync`.

### Task 5: Focus screen, outcome sheet, Today button, Shortcut launch

**Files:**

- Create: `src/app/FocusScreen.tsx`, `src/app/FocusOutcomeSheet.tsx`, `src/app/FocusLaunch.tsx` (Today button), `src/focus/shortcut.ts`, `src/app/focus.test.tsx`
- Modify: `src/app/Shell.tsx` (render `FocusScreen` on the `focus` tab; « Arrive bientôt » stays for `review`; state `focusTaskId` for preselection), `src/app/TodayScreen.tsx` (prop `onFocus: (taskId?: string) => void`, renders `FocusLaunch` under the priorities), `src/push/openLinks.ts` (third callback `onFocus()` for `?focus=1`, cleaned from the address like `task`), `src/push/device.ts` (`isAppleMobile(): boolean` — iPhone, or iPad including iPadOS reporting `MacIntel` with touch), `src/ui/app.css`

**Interfaces:**

- Consumes: Tasks 2–4; `useNow()` from `src/lib/useToday.ts`; Encre `FocusTimer`, `SegmentedControl`, `Chip`, `CoachMessage`, `Button`.
- Produces: `shortcutUrl(name: string, minutes: number): string` → `shortcuts://run-shortcut?name=<encoded>&input=text&text=<minutes>`; `runShortcut(name: string, minutes: number): void` (sets `location.href`, only when `isAppleMobile()`); `FocusScreen({ preselect }: { preselect: string | null })`.

Behaviour (spec §5.1, §5.3): idle view = today's open tasks (priorities first, `preselect` or the first open priority selected; multi-select; « Lancer » disabled with none), durations `25/5 | 50/10 | 90/15 | Perso` (Perso shows two number inputs bounded 5–180 and 0–30, prefilled from settings and saved with `updateSettings` on launch; last chosen preset in `localStorage['focus.lastPreset']`), « Aujourd'hui : N min de focus ». Launch → `startFocus` then `runShortcut(settings.iosShortcutName, plannedMin)`. Running view = `FocusTimer` (task title, « + N » for more), `focusCoach` text below, Pause/Reprendre and Arrêter; paused shows « Reprise dans m:ss »; break shows the break countdown and, at its end, « Encore une session ? » (same tasks and durations) / « Terminer ». Arrêter → `stopFocus` and `runShortcut(name, 0)`. When `needsOutcome`, `FocusOutcomeSheet` opens (« Qu'as-tu accompli ? », the session's tasks as checkboxes, a note, « Valider » → `finishFocus`, « Passer » → `finishFocus` with no tasks and no note). The running, paused and break views tick every second with their own 1-second clock (`useNow()` only refreshes every minute; keep using it for the idle view). On mount and on each phase change, `settleFocus` for the current session. `FocusLaunch` on Today shows « Lancer un focus » or, during a session, « Focus · N min » and calls `onFocus`.

- [ ] **Step 1: Failing tests** in `src/app/focus.test.tsx` (render `Shell`, fake timers or injected dates via `vi.setSystemTime`): `launching a session on the first priority shows the timer and the coach`; `on an iPhone the Shortcut opens with the minutes` (fakeDevice iphone → `location.href` assigned `shortcuts://run-shortcut?name=Focus&input=text&text=25`); `on a computer no Shortcut opens`; `a custom duration is used and remembered` (Perso 40/8 → session `plannedMin` 40, settings `customFocusMin` 40); `pause then the timer resumes by itself after 5 minutes`; `stopping on an iPhone turns the Concentration mode off` (text=0); `when the time is up, « Qu'as-tu accompli ? » ticks the tasks done`; `the Today button opens Focus with the priority selected`; `a focus notification link opens the Focus tab` (`/?focus=1`); `today's focus minutes are shown`.
- [ ] **Step 2: Run** `npx vitest run src/app/focus.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run lint && npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Browser check** with `?demo` at 375 px, light and dark: idle, running, paused, break and outcome views; nothing overflows; targets ≥ 44 px. Reset the viewport afterwards.
- [ ] **Step 6: Commit** `feat: focus screen, outcome question and Today launcher`.

### Task 6: Réglages > Focus (sites, Shortcut name, linked computers)

**Files:**

- Create: `src/app/FocusSettings.tsx`, `src/focus/extensionLinks.ts`, `src/app/focusSettings.test.tsx`
- Modify: `src/app/SettingsSheet.tsx` (a « Focus » section after « Rappels »)

**Interfaces:**

- Consumes: Task 2 (`siteDomain`, `makeLinkCode`, `tokenHash`), `updateSettings`/`useSettings`, `supabase` and `isConfigured` from `src/auth/supabase`.
- Produces in `extensionLinks.ts`: `interface ExtensionLink { id: string; label: string; createdAt: string; lastSeenAt: string | null }`; `listLinks(): Promise<ExtensionLink[]>`; `linkComputer(label: string): Promise<string>` — 32 random bytes base64url token, inserts `{ token_hash, label }` online, returns `makeLinkCode(VITE_SUPABASE_URL, token)`; `unlink(id: string): Promise<void>`. Errors surface as a thrown `Error` the UI turns into « Impossible pour le moment. Vérifie ta connexion. »

Behaviour: blocked sites as removable chips (`aria-label` « Retirer youtube.com ») plus an input and « Ajouter » (normalised with `siteDomain`, duplicates ignored, invalid input says « Ce n'est pas une adresse de site. »); « Nom du Raccourci » input saved on blur (empty → back to « Focus »); links to `docs/guides/focus-iphone.md` and `docs/guides/focus-chrome.md` on GitHub; « Ordinateurs reliés » list with « Délier » each and last seen (« vu il y a 2 min » / « jamais »); « Relier un ordinateur » asks a name (default « Ordinateur »), then shows the code once with « Copier » (`navigator.clipboard.writeText`) and « J'ai collé le code » to close it. Without Supabase (demo) the computers part says « Disponible une fois connecté. »

- [ ] **Step 1: Failing tests:** `a site typed as a URL is added once, normalised`; `a site can be removed`; `junk is refused with a message`; `an empty Shortcut name goes back to Focus`; `linking a computer stores only the hash and shows the code once` (mock `supabase.from('extension_tokens').insert` captures the row: has `token_hash` 64 hex chars, no field equals the token; the code parses with `parseLinkCode` and `tokenHash(token)` equals the stored hash; closing then reopening the section no longer shows the code); `unlinking removes the computer`.
- [ ] **Step 2: Run** `npx vitest run src/app/focusSettings.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run lint && npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: focus settings, blocked sites and linked computers`.

### Task 7: Server — `focus-status` and focus notifications

**Files:**

- Create: `supabase/functions/_shared/focusStatus.ts` (+ `.test.ts`), `supabase/functions/_shared/focusReminders.ts` (+ `.test.ts`), `supabase/functions/focus-status/index.ts`
- Modify: `supabase/functions/_shared/reminders.ts` (`Reminder.kind` += `'focus'`; `ReminderData.focus?: { session: FocusSessionCore; taskTitle: string } | null`), `supabase/functions/_shared/run.ts` (`runReminders` also sends `dueFocusReminders`; `payloadOf` gives the focus payload), `supabase/functions/_shared/store.ts` (`loadUser` loads the current session — latest `started_at` among non-deleted rows started in the last 24 h — and the first task's title), `supabase/functions/_shared/store.test.ts`, `docs/guides/deploiement.md` (deploy line for `focus-status --no-verify-jwt`)

**Interfaces:**

- Consumes: Task 2, Task 3 (`coachText` situations `focusEnd`, `focusResume`, `focusBreakEnd`).
- Produces in `focusReminders.ts`: `dueFocusReminders(now: Date, focus: ReminderData['focus'], sentKeys: Set<string>): Reminder[]` — events `end` at the effective focus end (sessions still `running`/`paused`), `resume` at `pausedAt + 5 min` (stored `paused`, expired), `breakEnd` at `end + breakMin` (`breakMin > 0`, status not `stopped`); each due when `0 ≤ now − at < CATCH_UP_MS` and its key unseen; quiet hours ignored; `title: 'Focus'`, body from `coachText` with `{title}`.
- Produces in `focusStatus.ts`: `interface FocusStatusBody { phase: FocusPhase | 'none'; phaseEndsAt: string | null; sessionId: string | null; taskTitle: string | null; blockedSites: string[] }`; `interface FocusStatusStore { userForHash(hash: string): Promise<string | null>; touch(hash: string, now: Date): Promise<void>; currentSession(userId: string, now: Date): Promise<FocusSessionCore | null>; taskTitle(id: string): Promise<string | null>; blockedSites(userId: string): Promise<string[]> }`; `focusStatus(token: string | null, now: Date, store: FocusStatusStore): Promise<{ status: 200 | 401; body: FocusStatusBody | null }>`. `focus-status/index.ts` reads `x-focus-token`, answers CORS preflight, uses the service key, returns JSON.

- [ ] **Step 1: Failing tests:** `focusReminders.test.ts`: `the end of focus is sent once`; `an expired pause sends « C'est reparti » and moves the end by 5 minutes`; `the end of the break is sent`; `a break of 0 minutes sends no break notification`; `a stopped session sends nothing`; `focus notifications ignore quiet hours`; `a late cron run within 10 minutes still sends, later does not`. `focusStatus.test.ts`: `no token or an unknown token is refused` (401, body null); `a linked computer gets the phase, its end, the first task and the blocked sites`; `with no session the phase is none`; `the computer is marked as seen`. `store.test.ts`: `the current focus session is the latest started in the last day`. Extend the `runReminders` test: `focus reminders go out with the focus payload` (`url: '/?focus=1'`, `tag: 'focus'`).
- [ ] **Step 2: Run** `npx vitest run supabase/functions/_shared` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: focus status for the extension and focus notifications`.

### Task 8: Chrome extension

**Files:**

- Create: `extension/manifest.json`, `extension/src/background.ts`, `extension/src/rules.ts` (+ `rules.test.ts`), `extension/src/poll.ts` (+ `poll.test.ts`), `extension/blocked.html`, `extension/src/blocked.ts`, `extension/popup.html`, `extension/src/popup.ts`, `extension/icons/*` (from the app icons), `vite.extension.config.ts`
- Modify: `package.json` (`build:extension`: vite build with that config into `extension/dist`, then `cd extension/dist && zip -qr ../focus-extension.zip .`; dev dependency `@types/chrome`), `.gitignore` (`extension/dist`, `extension/focus-extension.zip`), `vite.config.ts` test `include` (+ `extension/**/*.test.ts`), `tsconfig` coverage for `extension/src`, `.github/workflows/ci.yml` (run `npm run build:extension`), `eslint` globals for `chrome` in `extension/`

**Interfaces:**

- Consumes: Task 2 (`parseLinkCode`, `siteDomain`), Task 7 (`FocusStatusBody`, header `x-focus-token`).
- Produces in `rules.ts`: `blockingRules(status: FocusStatusBody | null, allowed: string[], now: Date, blockedPage: string): chrome.declarativeNetRequest.Rule[]` — `[]` unless `phase === 'focus'` and `phaseEndsAt > now`; otherwise one redirect rule (id 1) on `main_frame` with `requestDomains` = blocked minus allowed (subdomains match), redirecting to `blockedPage#<original URL>` via `regexSubstitution`.
- Produces in `poll.ts`: `nextStatus(prev: StoredStatus | null, result: { ok: true; body: FocusStatusBody } | { ok: false; unauthorized: boolean }, now: Date): StoredStatus | null` — `401` → null; network failure → `prev` only if its `phaseEndsAt > now`, else null; success → the new body. `allowedFor(sessionId: string | null, stored: { sessionId: string; domains: string[] } | null): string[]` — resets when the session changes.
- Manifest: MV3; `permissions: ["declarativeNetRequest", "alarms", "storage"]`; `optional_host_permissions: ["https://*.supabase.co/*"]`; `action.default_popup: popup.html`; background service worker `dist/background.js`; `web_accessible_resources` for `blocked.html` on `<all_urls>`.

Behaviour: background polls on install, on startup and on alarm `poll` (`periodInMinutes: 0.5`), sets alarm `edge` at `phaseEndsAt`, keeps `{status, allowed}` in `chrome.storage.local`, and re-applies rules after every change. Blocked page: « Tu es en session : « <tâche> », encore N min. », « Retour au travail » (`history.back()`, or `window.close()` when there is no history), « J'en ai besoin pour bosser » disabled with a visible 10-second countdown, then adds the domain to `allowed`, asks the background to re-apply, and `location.replace`s the original URL. Popup: paste the code → `parseLinkCode` → `chrome.permissions.request({ origins: [projectUrl + '/*'] })` → store `{ projectUrl, token }` → poll now → « Relié. Pendant une session, tes sites de distraction sont bloqués. »; when linked, « Délier cet ordinateur » clears storage and rules. All texts in French, Encre tokens for colours where simple.

- [ ] **Step 1: Failing tests:** `rules.test.ts`: `no rule outside a focus phase` (none, paused, break, over); `an expired status gives no rule`; `blocked sites minus the ones allowed this session`; `nothing to block gives no rule`; `the rule redirects main frames to the block page`. `poll.test.ts`: `a refused token clears everything`; `a failed poll keeps the last status only until its end`; `a new session forgets the sites allowed in the last one`.
- [ ] **Step 2: Run** `npx vitest run extension` — Expected: FAIL.
- [ ] **Step 3: Implement**, then `npm run build:extension` — Expected: `extension/focus-extension.zip` with `manifest.json` at its root.
- [ ] **Step 4: Run** `npm test && npm run lint && npm run typecheck && npm run build && npm run check:pwa && npm run build:extension` — Expected: PASS.
- [ ] **Step 5: Manual check** in the built-in browser is not possible for extensions: load `extension/dist` unpacked in a local Chrome only if Evan agrees; otherwise this is Evan's device check in Task 9.
- [ ] **Step 6: Commit** `feat: Chrome extension that blocks distraction sites during a session`.

### Task 9: Guides, README, version, release

**Files:**

- Create: `docs/guides/focus-iphone.md`, `docs/guides/focus-chrome.md`
- Modify: `README.md` (Focus feature, extension, guides), `package.json` version `0.4.0`, `docs/guides/deploiement.md` (phase 4 steps: `db push`, deploy `focus-status --no-verify-jwt`, redeploy `send-reminders`)

Content (spec §5.6, §5.4): iPhone guide — create the « Focus » Concentration mode (allow notifications from Focus and chosen people; home screen page with work apps only; Safari filter on a work tab group), build the Shortcut step by step (input `0` → turn Focus off; otherwise turn Focus on until now + N minutes; play the work playlist), optional automation « Quand Focus se désactive → mettre en pause », the limits (pauses don't extend it, stopping from the computer leaves it on until the planned time). Chrome guide — download `focus-extension.zip` from the latest release, unzip, `chrome://extensions` → Mode développeur → Charger l'extension non empaquetée, link the computer in Réglages > Focus, paste the code, accept the access request; the limits (desktop apps not blocked; a free blocker suggestion). Plain French, short steps, tutoiement.

- [ ] **Step 1:** Write both guides and the README/deploy updates; `npm run format`.
- [ ] **Step 2:** `npm test && npm run lint && npm run typecheck && npm run build && npm run check:pwa && npm run build:extension` — Expected: PASS.
- [ ] **Step 3: Commit** `docs: focus guides, README and v0.4.0`.
- [ ] **Step 4:** Whole-branch review (fresh reviewer), one fix pass, then PR to `main` with `Closes #<issue>`.
- [ ] **Step 5 (needs Evan's yes):** `npx supabase db push --remote` from the project folder; `npx supabase functions deploy focus-status --no-verify-jwt`; `npx supabase functions deploy send-reminders --no-verify-jwt`.
- [ ] **Step 6 (Evan, on device):** Shortcut and Concentration mode from the guide; a 25-min session from the iPhone: notifications silenced, playlist starts, Chrome on the computer blocks YouTube within 30 s, braked exit works, pause resumes by itself after 5 min, end notification arrives, minutes show.
- [ ] **Step 7:** After Evan confirms, `gh release create v0.4.0 --generate-notes --title "Phase 4 — Focus"` and `gh release upload v0.4.0 extension/focus-extension.zip`.
