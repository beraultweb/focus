import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { focusCoach } from '../../supabase/functions/_shared/coach.ts';
import { focusState } from '../../supabase/functions/_shared/focus.ts';
import { db } from '../data/db';
import {
  currentFocus,
  focusMinutesOn,
  pauseFocus,
  resumeFocus,
  settleFocus,
  startFocus,
  stopFocus,
} from '../data/focus';
import { updateSettings, useSettings } from '../data/settings';
import { useDayTasks, useOverdueTasks } from '../data/tasks';
import type { FocusSession, Task } from '../data/types';
import { runShortcut } from '../focus/shortcut';
import { useToday } from '../lib/useToday';
import { Button, CoachMessage, FocusTimer, SegmentedControl } from '../ui/encre';
import { FocusOutcomeSheet } from './FocusOutcomeSheet';

const PRESETS = [
  { value: '25', label: '25 / 5', focus: 25, rest: 5 },
  { value: '50', label: '50 / 10', focus: 50, rest: 10 },
  { value: '90', label: '90 / 15', focus: 90, rest: 15 },
  { value: 'perso', label: 'Perso', focus: 0, rest: 0 },
];
const LAST_PRESET = 'focus.lastPreset';
const DISMISSED = 'focus.dismissed';
/** How long after its break a finished session still offers another one. */
const AGAIN_FOR_MS = 60 * 60_000;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));
const mss = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Refreshes the time every second while a session is on screen, every minute otherwise. */
function useTicker(setNow: (d: Date) => void, fast: boolean): void {
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = setInterval(tick, fast ? 1000 : 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [setNow, fast]);
}

function useSessionTasks(session: FocusSession | null): Task[] {
  const ids = session?.taskIds.join(',') ?? '';
  const tasks = useLiveQuery(
    async () =>
      session
        ? (await db.tasks.bulkGet(session.taskIds)).filter((t): t is Task => !!t && !t.deletedAt)
        : [],
    [ids],
  );
  return tasks ?? [];
}

/** The finished session to offer again: the latest one, done, its break over less than an hour ago. */
function againOffer(sessions: FocusSession[], now: Date, dismissed: string | null) {
  const latest = sessions
    .filter((s) => !s.deletedAt)
    .reduce<FocusSession | null>((a, s) => (!a || s.startedAt > a.startedAt ? s : a), null);
  if (!latest || latest.status !== 'done' || latest.id === dismissed) return null;
  const breakEnd = Date.parse(latest.endsAt) + latest.breakMin * 60_000;
  const since = now.getTime() - breakEnd;
  return since >= 0 && since < AGAIN_FOR_MS ? latest : null;
}

const taskLabel = (tasks: Task[]) =>
  tasks.length ? `${tasks[0].title}${tasks.length > 1 ? ` + ${tasks.length - 1}` : ''}` : 'Focus';

export function FocusScreen({ preselect }: { preselect: string | null }) {
  const sessions = useLiveQuery(() => db.focusSessions.toArray(), []);
  const [now, setNow] = useState(() => new Date());
  const current = sessions ? currentFocus(sessions, now) : null;
  useTicker(setNow, !!current);
  const settings = useSettings();
  // « Terminer » on « Encore une session ? » is remembered, so the offer does not come back.
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED));
  const dismiss = (id: string) => {
    localStorage.setItem(DISMISSED, id);
    setDismissed(id);
  };
  // A finished session offers another one, from its break until an hour after; a stopped one doesn't.
  const again = !current && sessions ? againOffer(sessions, now, dismissed) : null;

  const state = current ? focusState(current, now) : null;
  const phase = state?.phase;
  // Writes the automatic resume once a pause runs out (and on opening, if it already did).
  useEffect(() => {
    if (current) void settleFocus(current.id, new Date());
  }, [current?.id, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const tasks = useSessionTasks(current ?? again);

  async function launch(input: { taskIds: string[]; plannedMin: number; breakMin: number }) {
    await startFocus(input, new Date());
    runShortcut(settings.iosShortcutName, input.plannedMin);
  }

  const relaunch = (s: FocusSession) =>
    void launch({ taskIds: s.taskIds, plannedMin: s.plannedMin, breakMin: s.breakMin });
  const againActions = (s: FocusSession) => (
    <div className="app-row app-focus-actions">
      <Button variant="ghost" onClick={() => dismiss(s.id)}>
        Terminer
      </Button>
      <Button onClick={() => relaunch(s)}>Relancer</Button>
    </div>
  );
  const resting = current && current.status === 'done' && current.id === dismissed;

  if (current && state && !resting) {
    const stop = async () => {
      await stopFocus(current.id, new Date());
      runShortcut(settings.iosShortcutName, 0);
    };
    const coach = <CoachMessage from="Coach">{focusCoach(state, current, now)}</CoachMessage>;
    if (state.phase === 'focus' || state.phase === 'paused') {
      const paused = state.phase === 'paused';
      return (
        <div className="app-focus">
          <FocusTimer
            total={current.plannedMin * 60}
            remaining={Math.min(state.remainingS, current.plannedMin * 60)}
            running={!paused}
            phase={paused ? 'En pause' : 'Focus'}
            task={taskLabel(tasks)}
            sub={
              paused && state.phaseEndsAt
                ? `Reprise dans ${mss((state.phaseEndsAt.getTime() - now.getTime()) / 1000)}`
                : undefined
            }
            onToggle={() =>
              void (paused
                ? resumeFocus(current.id, new Date())
                : pauseFocus(current.id, new Date()))
            }
            onStop={() => void stop()}
          />
          {coach}
        </div>
      );
    }
    const restLeft = state.phaseEndsAt ? (state.phaseEndsAt.getTime() - now.getTime()) / 1000 : 0;
    return (
      <div className="app-focus">
        {/* No break (or a break already over): no « Pause » timer stuck at 0:00. */}
        {state.phase === 'break' ? (
          <FocusTimer
            className="app-focus-break"
            total={Math.max(1, current.breakMin * 60)}
            remaining={restLeft}
            phase="Pause"
            task={taskLabel(tasks)}
            sub="Session terminée"
          />
        ) : null}
        {coach}
        {state.needsOutcome ? (
          <FocusOutcomeSheet key={current.id} session={current} />
        ) : current.status === 'done' ? (
          againActions(current)
        ) : null}
      </div>
    );
  }

  if (again) {
    return (
      <div className="app-focus">
        <p className="app-headline">Encore une session ?</p>
        <p className="app-muted">{taskLabel(tasks)}</p>
        {againActions(again)}
      </div>
    );
  }

  return <FocusIdle preselect={preselect} sessions={sessions ?? []} now={now} onLaunch={launch} />;
}

function FocusIdle({
  preselect,
  sessions,
  now,
  onLaunch,
}: {
  preselect: string | null;
  sessions: FocusSession[];
  now: Date;
  onLaunch: (input: { taskIds: string[]; plannedMin: number; breakMin: number }) => Promise<void>;
}) {
  const today = useToday();
  const settings = useSettings();
  // Today's open tasks, priorities first, then the ones left over from earlier days.
  const day = (useDayTasks(today) ?? []).filter((t) => t.status === 'open');
  const overdue = (useOverdueTasks(today) ?? []).filter((t) => t.status === 'open');
  const open = [
    ...day.filter((t) => t.isPriority),
    ...day.filter((t) => !t.isPriority),
    ...overdue.filter((t) => !day.some((d) => d.id === t.id)),
  ];
  const [picked, setPicked] = useState<string[] | null>(null);
  const fallback = open.find((t) => t.id === preselect) ?? open.find((t) => t.isPriority);
  const selected = (picked ?? (fallback ? [fallback.id] : [])).filter((id) =>
    open.some((t) => t.id === id),
  );
  const [preset, setPreset] = useState(() => {
    const last = localStorage.getItem(LAST_PRESET);
    return PRESETS.some((p) => p.value === last) ? last! : '25';
  });
  const [customFocus, setCustomFocus] = useState<string | null>(null);
  const [customBreak, setCustomBreak] = useState<string | null>(null);
  const [launching, setLaunching] = useState(false);
  const focusValue = customFocus ?? String(settings.customFocusMin);
  const breakValue = customBreak ?? String(settings.customBreakMin);

  const toggle = (id: string) =>
    setPicked(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  async function launch() {
    if (!selected.length || launching) return;
    setLaunching(true);
    let plannedMin: number;
    let breakMin: number;
    if (preset === 'perso') {
      const f = Number.parseInt(focusValue, 10);
      const b = Number.parseInt(breakValue, 10);
      plannedMin = clamp(Number.isNaN(f) ? settings.customFocusMin : f, 5, 180);
      breakMin = clamp(Number.isNaN(b) ? settings.customBreakMin : b, 0, 30);
      if (plannedMin !== settings.customFocusMin || breakMin !== settings.customBreakMin) {
        await updateSettings({ customFocusMin: plannedMin, customBreakMin: breakMin });
      }
    } else {
      const p = PRESETS.find((x) => x.value === preset)!;
      plannedMin = p.focus;
      breakMin = p.rest;
    }
    localStorage.setItem(LAST_PRESET, preset);
    await onLaunch({ taskIds: selected, plannedMin, breakMin });
  }

  return (
    <div className="app-focus">
      <div className="app-field">
        <span className="app-field-label">Sur quoi tu te concentres ?</span>
        {open.length ? (
          <ul className="app-list app-focus-tasks" aria-label="Tâches à faire">
            {open.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className="app-pick-item app-focus-task"
                  aria-pressed={selected.includes(t.id) ? 'true' : 'false'}
                  onClick={() => toggle(t.id)}
                >
                  {t.title}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="app-muted">Aucune tâche pour aujourd'hui. Ajoute-en une d'abord.</p>
        )}
      </div>
      <div className="app-field">
        <span className="app-field-label">Durée (focus / pause)</span>
        <SegmentedControl
          label="Durée"
          block
          options={PRESETS.map(({ value, label }) => ({ value, label }))}
          value={preset}
          onChange={setPreset}
        />
        {preset === 'perso' ? (
          <div className="app-row">
            <label className="app-field">
              <span className="app-field-label">Focus (min)</span>
              <input
                className="app-input"
                type="number"
                inputMode="numeric"
                min={5}
                max={180}
                value={focusValue}
                onChange={(e) => setCustomFocus(e.target.value)}
              />
            </label>
            <label className="app-field">
              <span className="app-field-label">Pause (min)</span>
              <input
                className="app-input"
                type="number"
                inputMode="numeric"
                min={0}
                max={30}
                value={breakValue}
                onChange={(e) => setCustomBreak(e.target.value)}
              />
            </label>
          </div>
        ) : null}
      </div>
      <Button
        size="lg"
        block
        icon="play"
        disabled={!selected.length || launching}
        onClick={() => void launch().finally(() => setLaunching(false))}
      >
        Lancer
      </Button>
      <p className="app-muted app-focus-today">
        Aujourd'hui : {focusMinutesOn(today, sessions, now)} min de focus
      </p>
    </div>
  );
}
