// The coach's rules for what lasts: a task dragging on, a task with no day for weeks, a habit or
// a routine missed day after day. Pure functions, shared by the app (the message on Today) and
// the send-reminders function (the coach's notifications), so both always agree.
import { isoWeekday } from './recurrence.ts';
import type { CoachSituation } from './reminders.ts';
import type { Insistence } from './settings.ts';
import { addDays, daysBetween, zonedDate } from './time.ts';

/** How hard the coach insists: 1 firm, 2 cash. « Douce » stays at 1. */
export type Level = 1 | 2;

export interface NTask {
  id: string;
  title: string;
  date: string | null;
  time: string | null;
  estimateMin: number | null;
  deadlineAt: string | null;
  status: 'open' | 'done' | 'dropped';
  deletedAt: string | null;
  templateId: string | null;
  recurrence: unknown | null;
  plannedOn: string | null;
  postponedCount: number;
  isPriority: boolean;
  createdAt: string;
}

export interface NHabit {
  id: string;
  name: string;
  days: number[];
  routineId: string | null;
  archived: boolean;
  deletedAt: string | null;
  createdAt: string;
  reminderTime: string | null;
}

export interface NRoutine {
  id: string;
  name: string;
  reminderTime: string | null;
  deletedAt: string | null;
}

export interface NLog {
  habitId: string;
  date: string;
  deletedAt: string | null;
}

export interface Stale {
  task: NTask;
  days: number;
  level: Level;
}

export interface Missed {
  id: string;
  kind: 'habit' | 'routine';
  name: string;
  missed: number;
  level: Level;
  reminderTime: string | null;
  /** Planned every day: its run is counted in « jours », otherwise in « fois ». */
  everyDay: boolean;
}

/**
 * How the coach talks about a stale task: by its days when it has dragged on a week or more,
 * by its postpones when that is why it is flagged (« 1 jour que … traîne » would be wrong).
 */
export function staleWords(
  days: number,
  lvl: Level,
  postponed: number,
): { situation: CoachSituation; days: string } {
  if (days < STALE_DAYS) return { situation: 'pushed', days: `${postponed} fois` };
  return { situation: lvl === 2 ? 'stale2' : 'stale1', days: daysWord(days) };
}

/** « 1 jour », « 9 jours ». */
export function daysWord(n: number): string {
  return n <= 1 ? '1 jour' : `${n} jours`;
}

/** How long a habit or routine was missed: « 2 jours », or « 2 fois » when not every day. */
export function missedDays(m: Missed): string {
  return m.everyDay ? daysWord(m.missed) : `${m.missed} fois`;
}

/** A task drags on after a week from its first planned day, or after three postpones. */
const STALE_DAYS = 7;
const STALE_POSTPONES = 3;
const STALE2_DAYS = 14;
const STALE2_POSTPONES = 5;
/** A deadline further than this leaves the task alone: it is not late, it is early. */
const FAR_DEADLINE_MS = 48 * 3_600_000;
const SLEEPY_DAYS = 14;
const MISSED = 2;
const MISSED2 = 4;
/** How far back a missed run is counted. */
const LOOKBACK = 15;

const level = (two: boolean, insistence: Insistence): Level =>
  two && insistence !== 'gentle' ? 2 : 1;

const isOneOff = (t: NTask) =>
  t.status === 'open' && !t.deletedAt && !t.templateId && t.recurrence == null;

/** Tasks dragging on, the worst first: nearest deadline, then most postponed, then oldest. */
export function staleTasks(
  tasks: NTask[],
  today: string,
  now: Date,
  insistence: Insistence,
): Stale[] {
  const out: Stale[] = [];
  for (const t of tasks) {
    if (!isOneOff(t) || t.date === null || t.date > today) continue;
    if (t.deadlineAt && new Date(t.deadlineAt).getTime() - now.getTime() > FAR_DEADLINE_MS)
      continue;
    const days = daysBetween(t.plannedOn ?? t.date, today);
    if (days < STALE_DAYS && t.postponedCount < STALE_POSTPONES) continue;
    out.push({
      task: t,
      days,
      level: level(days >= STALE2_DAYS || t.postponedCount >= STALE2_POSTPONES, insistence),
    });
  }
  const deadline = (s: Stale) =>
    s.task.deadlineAt ? new Date(s.task.deadlineAt).getTime() : Infinity;
  return out.sort(
    (a, b) =>
      deadline(a) - deadline(b) || b.task.postponedCount - a.task.postponedCount || b.days - a.days,
  );
}

/** The oldest task with no day, created two weeks ago or more. */
export function sleepyTask(
  tasks: NTask[],
  today: string,
  tz: string,
): { task: NTask; days: number } | null {
  let best: { task: NTask; days: number } | null = null;
  for (const t of tasks) {
    if (!isOneOff(t) || t.date !== null) continue;
    const days = daysBetween(zonedDate(new Date(t.createdAt), tz), today);
    if (days >= SLEEPY_DAYS && (!best || days > best.days)) best = { task: t, days };
  }
  return best;
}

const plannedOn = (h: NHabit, day: string) =>
  h.days.length === 0 || h.days.includes(isoWeekday(day));

/**
 * How many planned days in a row, before today, a set of habits was missed: a day counts when
 * one of them was planned and already existed, and none of the planned ones was done.
 */
function missedRun(habits: NHabit[], done: Set<string>, today: string, tz: string): number {
  let run = 0;
  for (let i = 1; i <= LOOKBACK; i++) {
    const day = addDays(today, -i);
    const planned = habits.filter(
      (h) => plannedOn(h, day) && zonedDate(new Date(h.createdAt), tz) <= day,
    );
    if (planned.length === 0) {
      if (habits.every((h) => zonedDate(new Date(h.createdAt), tz) > day)) break;
      continue;
    }
    if (planned.some((h) => done.has(`${h.id}:${day}`))) break;
    run++;
  }
  return run;
}

/**
 * Habits and routines missed two planned days in a row or more, planned today and not done yet:
 * routines first (a routine missed as a whole speaks for its habits), then the longest run.
 */
export function missedHabits(
  habits: NHabit[],
  routines: NRoutine[],
  logs: NLog[],
  today: string,
  tz: string,
  insistence: Insistence,
): Missed[] {
  const done = new Set(logs.filter((l) => !l.deletedAt).map((l) => `${l.habitId}:${l.date}`));
  const live = habits.filter((h) => !h.archived && !h.deletedAt);
  const entry = (
    id: string,
    kind: Missed['kind'],
    name: string,
    members: NHabit[],
    reminderTime: string | null,
  ): Missed | null => {
    const today_ = members.filter((h) => plannedOn(h, today));
    if (today_.length === 0 || today_.some((h) => done.has(`${h.id}:${today}`))) return null;
    const missed = missedRun(members, done, today, tz);
    if (missed < MISSED) return null;
    const everyDay = members.every((h) => h.days.length === 0 || h.days.length === 7);
    return {
      id,
      kind,
      name,
      missed,
      level: level(missed >= MISSED2, insistence),
      reminderTime,
      everyDay,
    };
  };
  const out: Missed[] = [];
  const spoken = new Set<string>();
  for (const r of routines) {
    if (r.deletedAt) continue;
    const members = live.filter((h) => h.routineId === r.id);
    const m = members.length ? entry(r.id, 'routine', r.name, members, r.reminderTime) : null;
    if (!m) continue;
    out.push(m);
    for (const h of members) spoken.add(h.id);
  }
  const single: Missed[] = [];
  for (const h of live) {
    if (spoken.has(h.id)) continue;
    const m = entry(h.id, 'habit', h.name, [h], h.reminderTime);
    if (m) single.push(m);
  }
  return [
    ...out.sort((a, b) => b.missed - a.missed),
    ...single.sort((a, b) => b.missed - a.missed),
  ];
}

/** Extra coach notifications a day: « Douce » 1, « Normale » 2, « Coup de pied » 3. */
export function coachCap(insistence: Insistence): number {
  return insistence === 'gentle' ? 1 : insistence === 'kick' ? 3 : 2;
}
