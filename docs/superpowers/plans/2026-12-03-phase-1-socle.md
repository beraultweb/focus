# Focus — Phase 1 (Socle) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public GitHub repo with CI, and an installable French PWA (iPhone + Chrome) where Evan signs in with an e-mail code and can create, check and delete simple tasks, offline-first, synced across devices through Supabase in seconds.

**Architecture:** Local-first. The UI reads and writes a Dexie (IndexedDB) database; every write also enqueues an `outbox` entry. A sync engine pushes the outbox to Supabase (`upsert`), pulls rows changed since the last pull, and applies Realtime changes. Postgres resolves conflicts with last-write-wins on `client_updated_at`. UI uses the Encre design system, ported to TypeScript.

**Tech Stack:** React 19, TypeScript, Vite 8, vite-plugin-pwa 2 (`injectManifest`), Dexie 4 + dexie-react-hooks, @supabase/supabase-js 2, Vitest + Testing Library + fake-indexeddb, PGlite (Postgres in-process, for migration tests — no Docker on this machine), ESLint + Prettier, GitHub Actions, Vercel.

**Spec:** `docs/superpowers/specs/2026-12-03-app-focus-design.md`

## Global Constraints

- UI text in French, tutoiement, sentence case; times « 14 h », « avant 14 h »; percentages « 42 % » (space before %). No emoji in the UI.
- Code, comments, commit messages in English; Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `ci:`); every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never commit secrets. Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public by design, protected by RLS) reach the browser. `.env*` ignored except `.env.example`.
- Every table: client-generated `id uuid`, `user_id`, `updated_at` (server), `client_updated_at` (device), `deleted_at` (soft delete). RLS `user_id = auth.uid()` on every table.
- Inputs ≥ 16 px font; touch targets ≥ 44 px; respect `env(safe-area-inset-*)` and `prefers-reduced-motion`.
- Check or add a task in ≤ 2 taps (check = 1 tap on the round box, without opening the task).
- Encre rules: accent (orange) only for what demands action; one `primary` Button per view; `data-theme` on `<html>` follows `prefers-color-scheme` unless overridden.
- Fonts self-hosted (`@fontsource/fraunces`, `@fontsource/dm-sans`); no request to Google Fonts.
- Git/GitHub work on account `beraultweb`, repo `beraultweb/focus` (public, MIT). One branch + one PR per task; CI must pass; Evan merges. After each PR, explain to Evan in plain French what happened (branch, commit, PR, CI, merge).
- Versions: latest stable at time of writing (React 19.3, Vite 8.4, Dexie 4.4, supabase-js 2.120, Vitest 5.1). If typescript-eslint or Vitest do not yet support TypeScript 7, pin `typescript@~5.9` and say so in the PR.
- Steps marked **[Evan]** need Evan's own accounts or clicks; Claude guides screen by screen and never types passwords.

## Review Focus

1. **Offline check then reconnect:** checking a task with no network shows it done immediately and it reaches the other device after reconnecting. → Task 6 test `push retries pending outbox after a failure`.
2. **Stale remote row arriving after a local edit:** a pull/Realtime row older than the local `client_updated_at`, or whose id has a pending outbox entry, must not overwrite the local row. → Task 6 test `applyRemote ignores older or pending rows`.
3. **Midnight / time zone:** "today" is the device's local date, not UTC (Evan in France at 00:30 must see the new day). → Task 4 test `localDate uses local time, not UTC`.
4. **Deleted on one device:** a soft-deleted task disappears from every list on other devices and is never resurrected by an older edit. → Task 5 test `older upsert cannot undelete`, Task 4 test `lists exclude deleted tasks`.
5. **Signed-out / expired session:** sync must not throw or drop the outbox while signed out; it resumes after sign-in. → Task 6 test `startSync without session keeps outbox`.

---

### Task 1: Repo, tooling, CI, GitHub

**Files:**

- Create: `package.json`, `tsconfig.json`, `tsconfig.node.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/test/setup.ts`, `src/App.test.tsx`, `eslint.config.js`, `.prettierrc`, `.env.example`, `LICENSE` (MIT, "Evan Berault"), `README.md`, `.github/workflows/ci.yml`, `.github/pull_request_template.md`
- Modify: `.gitignore` (add `coverage/`, `dev-dist/`)

**Interfaces:**

- Produces: npm scripts `dev`, `build`, `preview`, `test` (`vitest run`), `lint`, `typecheck` (`tsc --noEmit`), `format`.

- [ ] **Step 1:** Scaffold with `npm create vite@latest . -- --template react-ts` semantics (write files by hand if the folder is not empty), add Vitest (jsdom), Testing Library, ESLint (typescript-eslint, react-hooks), Prettier.
- [ ] **Step 2: Write the failing test** `src/App.test.tsx`: `renders the app title` — `render(<App />)`; `expect(screen.getByRole('heading', { name: /aujourd'hui/i })).toBeInTheDocument()`.
- [ ] **Step 3:** Run `npm test` → FAIL (template content). Make `App` render `<h1>Aujourd'hui</h1>`. Run → PASS. `npm run lint && npm run typecheck && npm run build` → all succeed.
- [ ] **Step 4:** `ci.yml` on `push` to `main` and `pull_request`: Node 22 LTS, `npm ci`, `lint`, `typecheck`, `test`, `build`; second job `gitleaks/gitleaks-action@v2`. README: one-paragraph English pitch, "Status: phase 1 in progress", license, then `## En français` section.
- [ ] **Step 5:** Commit on `main` (`chore: scaffold Vite React TypeScript app with CI`). Create the repo: `gh repo create beraultweb/focus --public --source . --push --description "Personal productivity PWA: tasks, habits, focus mode and a coach that insists."`. Then enable secret scanning push protection and protect `main` (require PR + `ci` checks) with `gh api`. Verify the first CI run is green: `gh run watch`.
- [ ] **Step 6:** Explain to Evan: repo, `main`, commit, push, CI, branch protection. From here on, every task: `git switch -c <type>/<short-name>`, commits, `gh pr create`, wait for green CI, Evan merges on GitHub, `git switch main && git pull`.

### Task 2: Encre design system in TypeScript

**Files:**

- Create: `design/encre/` (verbatim copy of the artifact's `project/` sources: `README.md`, `tokens.json`, `components/bundle.css`, `components/bundle.js`, `components/index.d.ts`, `components/*/preview.html`) — source of truth, not imported by the app.
- Create: `scripts/build-tokens.ts`, `src/ui/encre/tokens.css` (generated, committed), `src/ui/encre/encre.css` (= `bundle.css` without the Google Fonts `@import`), `src/ui/encre/fonts.ts`, `src/ui/encre/Icon.tsx`, `src/ui/encre/components/<Name>.tsx` for the 17 components, `src/ui/encre/index.ts`, `src/ui/theme.ts`, `src/dev/Gallery.tsx`
- Test: `src/ui/encre/encre.test.tsx`, `src/ui/theme.test.ts`, `scripts/build-tokens.test.ts`

**Interfaces:**

- Produces: named exports from `src/ui/encre` with exactly the props in `design/encre/components/index.d.ts` (`Icon, Button, IconButton, Badge, Chip, SegmentedControl, QuickAdd, SectionHeader, DayProgress, DeadlineTag, PriorityCard, TaskCard, HabitRow, StreakGrid, CoachMessage, FocusTimer, ReviewItem, TabBar` + their `*Props` types, `IconName`, `DeadlineLevel`).
- Produces: `buildTokensCss(tokens: unknown): string`; `applyTheme(pref: 'system' | 'light' | 'dark'): () => void` (returns unsubscribe).

- [ ] **Step 1: Failing tests.** `build-tokens.test.ts`: output contains `:root{` with `--surface-000:#f6f6f4`, `[data-theme="dark"]{` with `--surface-000:#0f0f0e`, and every non-color token group present in `tokens.json` (space, radius, shadow, font). `theme.test.ts`: `applyTheme('dark')` sets `document.documentElement.dataset.theme === 'dark'`; `'system'` follows a mocked `matchMedia('(prefers-color-scheme: dark)')` and updates on its `change` event. `encre.test.tsx`: `PriorityCard empty` renders « Choisir une priorité » and calls `onPick`; `TaskCard` check button calls `onToggle` once per click and does not open anything else; `DeadlineTag level="late"` text starts with « En retard »; `level="now"` starts with « Maintenant »; `DayProgress done={5} total={12}` shows « 42 % »; `QuickAdd` Enter calls `onAdd({ title: 'Appeler', priority: false })` and clears the field; `TabBar` marks the active tab `aria-current="page"` (or the attribute bundle.js uses).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement `build-tokens.ts` (run with `node --experimental-strip-types`, npm script `tokens`), port each component from `bundle.js` to TSX keeping class names and DOM identical so `encre.css` applies unchanged, `fonts.ts` imports the @fontsource weights used by `bundle.css` (DM Sans 400/500/600, Fraunces 400/500), `theme.ts`. Where bundle.js behavior differs from a test assertion above, bundle.js wins — adjust the test and note it in the PR.
- [ ] **Step 4:** Run → PASS. `Gallery.tsx` renders every component in both themes; shown when URL has `?gallery`. Compare visually with `design/encre/components/*/preview.html` (open both in the browser preview; screenshot each theme).
- [ ] **Step 5:** PR `feat: port Encre design system to TypeScript`.

### Task 3: Supabase schema for tasks

**Files:**

- Create: `supabase/config.toml` (`npx supabase init`), `supabase/migrations/20261203120000_tasks.sql`, `supabase/tests/supabase-shim.sql`, `supabase/tests/tasks.test.ts`

**Interfaces:**

- Produces table `public.tasks`: `id uuid pk`, `user_id uuid not null default auth.uid() references auth.users on delete cascade`, `title text not null check (length(title) between 1 and 500)`, `note text`, `date date`, `time time`, `deadline_at timestamptz`, `needs_prep boolean not null default false`, `is_priority boolean not null default false`, `estimate_min int`, `status text not null default 'open' check (status in ('open','done','dropped'))`, `done_at timestamptz`, `position double precision not null default 0`, `recurrence jsonb`, `template_id uuid`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`, `client_updated_at timestamptz not null`, `deleted_at timestamptz`. Index `(user_id, updated_at)`.
- Produces trigger `tasks_lww` (BEFORE INSERT OR UPDATE): sets `updated_at = now()`; on UPDATE, if `NEW.client_updated_at < OLD.client_updated_at` returns `OLD` unchanged (stale write ignored).
- RLS enabled; policies for `authenticated` select/insert/update/delete with `user_id = auth.uid()`; `alter publication supabase_realtime add table public.tasks`.

- [ ] **Step 1: Failing tests** (`tasks.test.ts`, PGlite; `supabase-shim.sql` creates `auth` schema, `auth.users`, `auth.uid()` reading `current_setting('request.jwt.claim.sub', true)::uuid`, roles `authenticated`/`anon`, publication `supabase_realtime`, then the migration is applied): `newer upsert wins`; `older upsert is ignored` (row keeps newer title, `updated_at` unchanged); `older upsert cannot undelete` (row with `deleted_at` set stays deleted when an older `client_updated_at` upsert arrives); `rls hides other users' rows` (as `authenticated` with sub = user A, a row of user B is not selected and cannot be updated); `title must not be empty`.
- [ ] **Step 2:** `npx vitest run supabase/tests` → FAIL.
- [ ] **Step 3:** Write the migration. If PGlite cannot switch roles for the RLS test, keep the test marked `it.skip` with a comment and add the RLS check to Task 8's manual verification instead.
- [ ] **Step 4:** Run → PASS. Include `supabase/tests` in the CI `test` run.
- [ ] **Step 5:** PR `feat: add tasks table with last-write-wins and RLS`.

### Task 4: Local database and task repository

**Files:**

- Create: `src/data/types.ts`, `src/data/db.ts`, `src/data/tasks.ts`, `src/lib/dates.ts`, `src/lib/id.ts`
- Test: `src/data/tasks.test.ts`, `src/lib/dates.test.ts`

**Interfaces:**

- Produces `type Task` (camelCase mirror of the table: `id, userId, title, note, date, time, deadlineAt, needsPrep, isPriority, estimateMin, status, doneAt, position, recurrence, templateId, createdAt, updatedAt, clientUpdatedAt, deletedAt`; dates as ISO strings, `date` as `'YYYY-MM-DD' | null`).
- Produces `type OutboxEntry = { seq?: number; table: 'tasks'; rowId: string; queuedAt: string }`.
- Produces `class FocusDB extends Dexie` with tables `tasks` (`id, date, status, updatedAt, deletedAt`), `outbox` (`++seq, rowId`), `meta` (`key`); `export const db`.
- Produces `localDate(d?: Date): string` (`'YYYY-MM-DD'`, local time), `addDays(date: string, n: number): string`, `newId(): string` (`crypto.randomUUID()`).
- Produces in `tasks.ts`: `createTask(input: { title: string; date: string | null; isPriority?: boolean }): Promise<Task>`, `toggleTask(id: string): Promise<void>`, `deleteTask(id: string): Promise<void>` (sets `deletedAt`), `useDayTasks(date: string): Task[] | undefined`, `useInboxTasks(): Task[] | undefined`. Every write sets `clientUpdatedAt = new Date().toISOString()` and adds one outbox entry in the same Dexie transaction.

- [ ] **Step 1: Failing tests** (fake-indexeddb): `createTask stores the task and one outbox entry`; `toggleTask sets status done with doneAt, then back to open with doneAt null`; `lists exclude deleted tasks`; `useDayTasks returns only that date's non-deleted tasks ordered by position` (test the underlying query function `listDayTasks(date)` directly); `inbox lists tasks with date null`; `localDate uses local time, not UTC` (with `TZ=Europe/Paris`, `new Date('2026-12-03T23:30:00Z')` → `'2026-12-04'`; set `process.env.TZ` in the Vitest config for this file).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** PR `feat: add local-first task store with outbox`.

### Task 5: Supabase client and e-mail code sign-in

**Files:**

- Create: `src/auth/supabase.ts`, `src/auth/useSession.ts`, `src/auth/SignIn.tsx`
- Test: `src/auth/SignIn.test.tsx`
- Modify: `.env.example` (`VITE_SUPABASE_URL=`, `VITE_SUPABASE_ANON_KEY=`), `src/App.tsx` (show `SignIn` when no session)

**Interfaces:**

- Produces `supabase: SupabaseClient` (from `import.meta.env`; `auth.persistSession: true`); `useSession(): { session: Session | null; loading: boolean }`.
- `SignIn` props: `{ client?: Pick<SupabaseClient, 'auth'> }` (defaults to `supabase`, injectable for tests).

- [ ] **Step 1: Failing test** `sign in with e-mail code`: type `evan@example.com`, press « Recevoir un code » → `signInWithOtp` called with `{ email: 'evan@example.com' }`; screen shows « Code reçu par e-mail » input (`inputMode="numeric"`, `autoComplete="one-time-code"`, 6 digits); typing `123456` calls `verifyOtp({ email, token: '123456', type: 'email' })`. Second test: error from `verifyOtp` shows « Code incorrect ou expiré. Réessaie. ».
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement with Encre `Button` (primary, lg, block) and a 16 px input. **Step 4:** Run → PASS.
- [ ] **Step 5:** PR `feat: add e-mail code sign-in`.

### Task 6: Sync engine

**Files:**

- Create: `src/sync/mapping.ts`, `src/sync/push.ts`, `src/sync/pull.ts`, `src/sync/apply.ts`, `src/sync/realtime.ts`, `src/sync/engine.ts`, `src/sync/useSyncStatus.ts`
- Test: `src/sync/sync.test.ts` (fake Supabase client: in-memory table, `upsert`, `select().gt().order()`, scripted failures)

**Interfaces:**

- Produces `toRow(t: Task): TaskRow` / `fromRow(r: TaskRow): Task` (snake_case ↔ camelCase).
- Produces `pushOutbox(client, userId): Promise<{ pushed: number }>` — reads outbox in `seq` order, upserts current local rows in batches of 100 (`onConflict: 'id'`), deletes the outbox entries it sent only after success.
- Produces `pullChanges(client): Promise<{ applied: number }>` — selects `updated_at > meta.lastPulledAt` ordered by `updated_at`, applies via `applyRemote`, stores the max `updated_at` as `meta.lastPulledAt`.
- Produces `applyRemote(rows: TaskRow[]): Promise<number>` — skips a row if its id has an outbox entry or if the local `clientUpdatedAt` is newer.
- Produces `startSync(client, getUserId: () => string | null): () => void` — runs push then pull at start, on `online`, on `visibilitychange` to visible, every 15 s, and after each local write (debounced 500 ms); subscribes Realtime `postgres_changes` on `tasks` filtered by `user_id`; does nothing (and keeps the outbox) while `getUserId()` is null.
- Produces `useSyncStatus(): { online: boolean; pending: number }`.

- [ ] **Step 1: Failing tests:** `toRow/fromRow round-trip`; `pushOutbox sends rows and clears outbox`; `push retries pending outbox after a failure` (first upsert rejects → outbox kept; second call succeeds → outbox empty); `pullChanges applies newer remote rows and advances lastPulledAt`; `applyRemote ignores older or pending rows`; `startSync without session keeps outbox`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** PR `feat: add offline-first sync with Supabase`.

### Task 7: Phase 1 screens

**Files:**

- Create: `src/app/Shell.tsx` (TabBar: Aujourd'hui, Boîte, Habitudes, Focus, Bilan — the last three show « Arrive bientôt »), `src/app/TodayScreen.tsx`, `src/app/InboxScreen.tsx`, `src/app/AddTaskSheet.tsx`, `src/app/TaskSheet.tsx`, `src/app/SyncBadge.tsx`, `src/lib/format.ts`
- Test: `src/app/today.test.tsx`, `src/lib/format.test.ts`
- Modify: `src/App.tsx`

**Interfaces:**

- Consumes Task 2 components, Task 4 repository, Task 6 `useSyncStatus`.
- Produces `formatDayTitle(date: string): string` (« Jeudi 3 décembre »), `formatDuration(min: number): string` (« 25 min », « 1 h 15 »).

- [ ] **Step 1: Failing tests:** `formatDayTitle('2026-12-03') === 'Jeudi 3 décembre'`; `formatDuration(75) === '1 h 15'`, `formatDuration(25) === '25 min'`; `add a task in two taps` (tap « Ajouter une tâche » → input is focused; type « Appeler la banque » + Enter → a TaskCard « Appeler la banque » appears in today's list); chip « Un jour » sends it to the Boîte tab instead; `check a task with one tap` (tap its round box → rendered done, still listed); `delete from task sheet` (tap title → sheet → « Supprimer » → gone); SyncBadge shows « Hors ligne » when `navigator.onLine` is false and « 2 modifications en attente » when pending = 2, nothing when synced.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement: header `display` = day title, list of `TaskCard`, floating `IconButton` « Ajouter une tâche » (`plus`), sheet with `QuickAdd autoFocus` + `Chip`s Aujourd'hui / Demain / Un jour; empty state « Rien de prévu. Ajoute ta première tâche. ». **Step 4:** Run → PASS. Check in the browser preview at 390×844 in both themes.
- [ ] **Step 5:** PR `feat: add today and inbox screens`.

### Task 8: PWA, deployment and devices

**Files:**

- Create: `src/sw.ts` (Workbox precache of the build + runtime cache for fonts; empty `push` handler placeholder is NOT added — phase 3), `public/logo.svg`, `pwa-assets.config.ts`, `docs/guides/deploiement.md` (French, step by step), `.github/workflows/keepalive.yml`
- Modify: `vite.config.ts` (VitePWA `strategies: 'injectManifest'`, manifest: `name: 'Focus'`, `short_name: 'Focus'`, `lang: 'fr'`, `display: 'standalone'`, `start_url: '/'`, `background_color`/`theme_color` from `surface-000` light), `index.html` (`apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style=black-translucent`, `apple-touch-icon`, `viewport-fit=cover`), `README.md` (screenshot, features, architecture diagram, self-hosting section)

- [ ] **Step 1: Failing check:** test `build emits manifest and service worker` — after `npm run build`, `dist/manifest.webmanifest` parses with `name === 'Focus'` and `dist/sw.js` exists (Vitest test reading `dist/`, run in CI after build).
- [ ] **Step 2:** Implement; generate icons (`npx pwa-assets-generator`); `npm run build && npx vitest run src/pwa.test.ts` → PASS.
- [ ] **Step 3 [Evan]:** Create Supabase project (region Europe, Frankfurt/Paris), copy URL + anon key into `.env.local`; Auth → Email template « Magic Link » includes `{{ .Token }}`; Auth → URL config site URL = Vercel URL. Claude runs `npx supabase link` + `npx supabase db push` after Evan runs `npx supabase login`.
- [ ] **Step 4 [Evan]:** Vercel: import `beraultweb/focus`, add the two env vars, deploy. Claude sets repo secrets for keepalive (`gh secret set SUPABASE_URL`, `SUPABASE_ANON_KEY`); `keepalive.yml` runs `0 6 */3 * *` and on `workflow_dispatch`, `curl -f "$SUPABASE_URL/rest/v1/tasks?select=id&limit=1"` with the anon key (RLS returns `[]`, which is enough activity). Trigger it once: `gh workflow run keepalive.yml` → success.
- [ ] **Step 5 [Evan]:** Sign in on iPhone (Safari → Partager → Sur l'écran d'accueil → open the installed app → code) and on PC Chrome (Installer l'app). Then Auth → disable « Allow new users to sign up ».
- [ ] **Step 6: Verification (phase done criteria):** task created on PC appears on iPhone within ~5 s; check on iPhone in airplane mode → shown done, badge « 1 modification en attente »; airplane off → PC shows it done; RLS check if skipped in Task 3: with the anon key and no session, `curl` returns `[]`.
- [ ] **Step 7:** PR `feat: make the app installable and deploy it`; after merge: `gh release create v0.1.0 --generate-notes --title "Phase 1 — Socle"`. Show Evan the running app.
