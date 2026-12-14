// Focus sessions on the device. Every write goes through the outbox like tasks; the phase of a
// session is never stored, it is read from its timestamps (supabase/functions/_shared/focus.ts).
import { useLiveQuery } from 'dexie-react-hooks';
import { focusDoneS, focusState, PAUSE_MAX_MS } from '../../supabase/functions/_shared/focus.ts';
import { localDate } from '../lib/dates';
import { newId } from '../lib/id';
import { db } from './db';
import { completeTask } from './tasks';
import type { FocusSession } from './types';
import { patchRow, saveRow } from './write';

const MINUTE = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

const update = (id: string, change: (s: FocusSession) => Partial<FocusSession>) =>
  patchRow<FocusSession>('focus_sessions', id, change);

const isOpen = (s: FocusSession) =>
  !s.deletedAt && (s.status === 'running' || s.status === 'paused');

/** Starts a session now. Only one at a time: any other open session is stopped first. */
export async function startFocus(
  input: { taskIds: string[]; plannedMin: number; breakMin: number },
  now = new Date(),
): Promise<FocusSession> {
  const open = await db.focusSessions.filter(isOpen).toArray();
  for (const s of open) await stopFocus(s.id, now);
  const ts = new Date().toISOString();
  const session: FocusSession = {
    id: newId(),
    userId: null,
    taskIds: input.taskIds,
    plannedMin: input.plannedMin,
    breakMin: input.breakMin,
    startedAt: now.toISOString(),
    endsAt: iso(now.getTime() + input.plannedMin * MINUTE),
    pausedAt: null,
    focusS: 0,
    status: 'running',
    outcomeNote: null,
    createdAt: ts,
    updatedAt: null,
    clientUpdatedAt: ts,
    deletedAt: null,
  };
  await saveRow('focus_sessions', session);
  return session;
}

/** Pauses the focus time (not the break). An expired earlier pause is settled on the way. */
export function pauseFocus(id: string, now = new Date()): Promise<void> {
  return update(id, (s) => {
    const state = focusState(s, now);
    if (state.phase !== 'focus') return {};
    return {
      status: 'paused',
      pausedAt: now.toISOString(),
      endsAt: state.focusEndsAt.toISOString(),
    };
  });
}

/** Resumes: the end moves by the pause, never by more than the longest pause. */
export function resumeFocus(id: string, now = new Date()): Promise<void> {
  return update(id, (s) => {
    if (s.status !== 'paused' || !s.pausedAt) return {};
    const paused = Math.min(now.getTime() - Date.parse(s.pausedAt), PAUSE_MAX_MS);
    return {
      status: 'running',
      pausedAt: null,
      endsAt: iso(Date.parse(s.endsAt) + Math.max(0, paused)),
    };
  });
}

/** Writes the automatic resume of a pause that ran out. Nothing to write otherwise. */
export async function settleFocus(id: string, now = new Date()): Promise<void> {
  const s = await db.focusSessions.get(id);
  if (!s || s.status !== 'paused' || !s.pausedAt) return;
  if (now.getTime() < Date.parse(s.pausedAt) + PAUSE_MAX_MS) return;
  await resumeFocus(id, now);
}

/** Stops an open session early, keeping the focus time done so far. */
export function stopFocus(id: string, now = new Date()): Promise<void> {
  return update(id, (s) =>
    isOpen(s) ? { status: 'stopped', pausedAt: null, focusS: focusDoneS(s, now) } : {},
  );
}

/** « Qu'as-tu accompli ? » answered: ticks the tasks done and closes the session. */
export async function finishFocus(
  id: string,
  outcome: { doneTaskIds: string[]; note: string | null },
): Promise<void> {
  for (const taskId of outcome.doneTaskIds) await completeTask(taskId);
  await update(id, (s) => ({
    status: 'done',
    pausedAt: null,
    focusS: s.plannedMin * 60,
    outcomeNote: outcome.note,
  }));
}

/**
 * A session started on another device while this one ran (neither knew of the other) is
 * stopped where the newer one began, so its time does not count twice. Run after a pull.
 */
export async function stopSuperseded(now = new Date()): Promise<void> {
  const sessions = (await db.focusSessions.toArray()).filter((s) => !s.deletedAt);
  for (const s of sessions.filter(isOpen)) {
    const next = sessions
      .filter((o) => o.id !== s.id && o.startedAt > s.startedAt)
      .reduce<string | null>((a, o) => (!a || o.startedAt < a ? o.startedAt : a), null);
    if (next) await stopFocus(s.id, new Date(Math.min(Date.parse(next), now.getTime())));
  }
}

/** The session to show: the latest started, while it runs, rests, or awaits its outcome. */
export function currentFocus(sessions: FocusSession[], now: Date): FocusSession | null {
  const latest = sessions
    .filter((s) => !s.deletedAt)
    .reduce<FocusSession | null>((a, s) => (!a || s.startedAt > a.startedAt ? s : a), null);
  if (!latest) return null;
  const state = focusState(latest, now);
  return state.phase !== 'over' || state.needsOutcome ? latest : null;
}

export function useCurrentFocus(now: Date): FocusSession | null | undefined {
  const sessions = useLiveQuery(() => db.focusSessions.toArray(), []);
  return sessions && currentFocus(sessions, now);
}

/** Minutes of focus on a local day, pauses excluded, rounded down. */
export function focusMinutesOn(day: string, sessions: FocusSession[], now: Date): number {
  const seconds = sessions
    .filter((s) => !s.deletedAt && localDate(new Date(s.startedAt)) === day)
    .reduce((sum, s) => sum + focusDoneS(s, now), 0);
  return Math.floor(seconds / 60);
}

export function useFocusMinutes(day: string, now: Date): number | undefined {
  const sessions = useLiveQuery(() => db.focusSessions.toArray(), []);
  return sessions && focusMinutesOn(day, sessions, now);
}
