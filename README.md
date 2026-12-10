# Focus

A personal productivity app for people who procrastinate: your **3 priorities of the day** first, tasks and habits next, reminders that **insist until the task is done**, a focus mode that blocks distractions, and an evening review where nothing gets postponed silently.

Installable web app (PWA) for iPhone, iPad, Mac and Windows. **Offline-first**, synced across devices in seconds. Runs entirely on free tiers. Interface in French.

[![CI](https://github.com/beraultweb/focus/actions/workflows/ci.yml/badge.svg)](https://github.com/beraultweb/focus/actions/workflows/ci.yml)

<p align="center"><img src="docs/images/today.jpg" alt="The Today screen: day progress, the three priorities, habits by routine and tasks by time of day" width="320"></p>

## Roadmap

| Phase                 | Content                                                              | Status      |
| --------------------- | -------------------------------------------------------------------- | ----------- |
| 1. Foundation         | PWA, e-mail code sign-in, offline-first sync, tasks                  | Done        |
| 2. Daily core         | Today screen, 3 priorities, deadlines, inbox, habits and streaks     | Done        |
| 3. Reminders          | Web Push, escalating reminders, quiet hours, rule-based coach        | Done        |
| 4. Focus              | Pomodoro timer, iOS Focus mode shortcut, Chrome blocking extension   | Done        |
| 5. Review             | Evening review and planning, projects, weekly review                 | Done        |
| 6. Timeline and coach | Day timeline with drag and drop, block notifications, stronger coach | In progress |

Design: [docs/superpowers/specs](docs/superpowers/specs/2026-12-03-app-focus-design.md) · Plans: [docs/superpowers/plans](docs/superpowers/plans)

## How it works

```mermaid
flowchart LR
  UI[React screens] -->|read / write| DB[(IndexedDB<br/>Dexie)]
  DB -->|outbox| Sync[Sync engine]
  Sync -->|upsert| SB[(Supabase Postgres<br/>RLS + last-write-wins)]
  SB -->|pull + Realtime| Sync
  Sync -->|apply| DB
```

- The UI never waits for the network: it reads and writes a local database, so the app opens instantly and works offline.
- Every local change is queued in an **outbox**; the sync engine pushes it when the network is there, then pulls what changed on other devices. Supabase Realtime brings live updates.
- Conflicts: **last write wins**, decided by a Postgres trigger on the time the change was made on the device. A stale offline edit can never overwrite a newer one.
- Reminders: every minute, **pg_cron** calls a Supabase **Edge Function** that works out which reminders are due (deadline escalation, priorities, habits, quiet hours, in the user's time zone) and sends them by **Web Push** to the installed iPhone app. A log keyed per reminder makes each one go out at most once. The same rules, written once in TypeScript, also run in the app to show the next reminder and the coach's message.
- Focus sessions: a session is a row synced like the rest, and its state (focus, pause, break) is worked out from its times, so every device agrees without talking to each other. On iPhone, launching a session runs a **Shortcut** that turns on a Concentration mode until the end. On a computer, a **Chrome extension** (Manifest V3) asks a small Edge Function every 30 seconds whether a session is on and blocks the distraction sites with `declarativeNetRequest`. It is linked with a one-time code; only the code's SHA-256 hash is stored.
- Evening review: the **Bilan** tab is one screen. It sums up the day (percentage, priorities, focus time, habits), then shows tomorrow with the tasks not finished today already in it: each one can be starred, rescheduled or dropped, and « C'est prêt » moves the rest to tomorrow, counting each move. A review day ends at 4 am, so a review after midnight still closes the evening. One evening notification, sent by the same cron as the reminders, unless the day is already reviewed. A review missed in the evening comes back the next morning as a banner on Today.
- Projects: the **Projets** tab holds tasks written in advance, in order, for each project, with a progress bar and the focus time spent (a session's time is shared equally between its tasks). Tasks with no day and no project wait in « À trier ». Every evening the review offers each project's next two tasks for tomorrow, and the coach points out a project with nothing planned this week.
- Weekly review: in the **Bilan** tab, « Semaine » shows the week day by day (each day's percentage, worked out from the data even without a review), priorities, focus, habits, what moved in each project and the tasks pushed back three times or more. On Sunday evening, the same screen prepares the next week: last week's unfinished tasks are already in it, each project's next tasks can be picked for the week, and one « C'est prêt » closes it. Picked tasks show on Today under « Cette semaine » and first in the evening review; they never drop out on their own when a week ends.
- Timeline: on Today, a « Liste | Timeline » switch shows the day hour by hour, from the end of quiet hours to their start. Tasks with an hour are blocks on a 15-minute grid; routines, habits and focus sessions show where they fall; tasks without an hour wait in « À placer », and « Ce soir » holds the evening. A block is moved or resized by dragging: with the mouse right away, with a finger after a 300 ms press, so a swipe still scrolls. The arrows show other days, to plan tomorrow in the morning or the evening before. At the start of each block, a notification announces it and asks whether the one before is finished; a block nothing follows gets one at its end. A late block, or the notification, opens « Où en est cette tâche ? »: Finie, Encore 15 min (the blocks after it shift), Plus tard aujourd'hui, or Demain.
- Coach: rule-based, no AI. Its words are blunt but never rude, and the rules are written once and shared by the app and the reminder function. It points out a task dragging on (a week since the first day it was planned for, or three postpones; not when its deadline is still far), a task with no day for two weeks (on Mondays), a habit or routine missed two planned days in a row, no priority by mid-morning, nothing done by noon, a milestone streak, and a comeback after a bad day. Situations that last get a second, harder level after two weeks or four misses, except with « Douce ». On Today, under its message, « Maintenant » proposes a task that fits before the next block. Beyond the usual reminders it sends at most 1, 2 or 3 notifications of its own a day, by insistence, never in quiet hours.
- Security: Postgres **Row Level Security**, one user per project, sign-ups closed after the owner signs in.

## Stack

React 19 · TypeScript · Vite · vite-plugin-pwa (Workbox) · Dexie · Supabase (Postgres, Auth, Realtime, Edge Functions on Deno, pg_cron) · Web Push (VAPID) · Vitest + Testing Library · PGlite (migration tests without Docker) · GitHub Actions · Vercel

Design system: **Encre** ([design/encre](design/encre)), ported to typed React in [src/ui/encre](src/ui/encre).

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase URL and anon key
npm run dev
```

- `http://localhost:5173/?demo`: the screens on local data, no Supabase needed.
- `http://localhost:5173/?gallery`: every design system component, light and dark.
- `npm test`, `npm run lint`, `npm run typecheck`, `npm run build && npm run check:pwa`.
- `npm run build:extension`: builds the Chrome extension into `extension/dist` and `extension/focus-extension.zip`.

## Deploy your own copy

Focus is single-user by design: deploy your own copy with your own free Supabase and Vercel projects. Step-by-step guide (in French): [docs/guides/deploiement.md](docs/guides/deploiement.md).

Focus sessions on your devices (in French): [iPhone Concentration mode and Shortcut](docs/guides/focus-iphone.md) · [Chrome extension](docs/guides/focus-chrome.md).

## License

[MIT](LICENSE)

---

## En français

Focus est une app perso de productivité pour arrêter de procrastiner : les 3 priorités du jour en premier, des rappels qui insistent jusqu'à ce que ce soit fait, un mode focus qui bloque les distractions, des projets dont tu écris les tâches à l'avance et un bilan du soir où rien n'est reporté en silence. Installable sur iPhone et sur PC, utilisable hors ligne, synchronisée en quelques secondes, gratuite.

Pour installer ta propre copie : [guide de déploiement](docs/guides/deploiement.md). Pour le mode focus : [sur iPhone](docs/guides/focus-iphone.md) et [sur Chrome](docs/guides/focus-chrome.md).
