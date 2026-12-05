import { useLiveQuery } from 'dexie-react-hooks';
import { v5 as uuidv5 } from 'uuid';
import { newId } from '../lib/id';
import { db } from './db';
import { isScheduled, lastDays, streakOf } from './streaks';
import type { Habit, HabitLog, Routine } from './types';
import { patchRow, saveRow } from './write';

export { isScheduled } from './streaks';

/** Fixed namespace for habit log ids: the same habit and day give the same id on every device. */
const HABIT_NAMESPACE = 'c3d4a7e2-58b1-4f0e-9d6a-2b7f41e8c905';

/** Same limit as the check constraints on public.habits.name and public.routines.name. */
const NAME_MAX = 100;
const now = () => new Date().toISOString();

let lastPosition = 0;
function nextPosition(): number {
  lastPosition = Math.max(Date.now(), lastPosition + 1);
  return lastPosition;
}

function base() {
  const at = now();
  return {
    id: newId(),
    userId: null,
    createdAt: at,
    updatedAt: null,
    clientUpdatedAt: at,
    deletedAt: null,
  };
}

const cleanName = (name: string, fallback = '') => name.trim().slice(0, NAME_MAX) || fallback;
const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;

/* ---------- Routines ---------- */

export async function createRoutine(name: string): Promise<Routine> {
  const routine: Routine = {
    ...base(),
    name: cleanName(name, 'Routine'),
    reminderTime: null,
    position: nextPosition(),
  };
  await saveRow('routines', routine);
  return routine;
}

export function renameRoutine(id: string, name: string): Promise<void> {
  return patchRow<Routine>('routines', id, (r) => ({ name: cleanName(name, r.name) }));
}

/** Removes a routine; its habits stay, without a routine. */
export async function deleteRoutine(id: string): Promise<void> {
  const habits = await db.habits.where('routineId').equals(id).toArray();
  for (const h of habits) await patchRow<Habit>('habits', h.id, () => ({ routineId: null }));
  await patchRow<Routine>('routines', id, () => ({ deletedAt: now() }));
}

async function liveRoutines(): Promise<Routine[]> {
  return (await db.routines.filter((r) => !r.deletedAt).toArray()).sort(byPosition);
}

/** Swaps two neighbours' positions: dir -1 moves up, 1 moves down. */
async function swap<T extends Routine | Habit>(
  table: 'routines' | 'habits',
  list: T[],
  id: string,
  dir: -1 | 1,
): Promise<void> {
  const i = list.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  const [a, b] = [list[i], list[j]];
  await patchRow<T>(table, a.id, () => ({ position: b.position }) as Partial<T>);
  await patchRow<T>(table, b.id, () => ({ position: a.position }) as Partial<T>);
}

export async function moveRoutine(id: string, dir: -1 | 1): Promise<void> {
  await swap('routines', await liveRoutines(), id, dir);
}

/* ---------- Habits ---------- */

export async function createHabit(input: {
  name: string;
  icon?: string | null;
  days?: number[];
  reminderTime?: string | null;
  routineId?: string | null;
}): Promise<Habit> {
  const habit: Habit = {
    ...base(),
    name: cleanName(input.name, 'Habitude'),
    icon: input.icon ?? null,
    days: [...new Set(input.days ?? [])].sort((a, b) => a - b),
    reminderTime: input.reminderTime ?? null,
    routineId: input.routineId ?? null,
    position: nextPosition(),
    archived: false,
  };
  await saveRow('habits', habit);
  return habit;
}

export type HabitPatch = Partial<
  Pick<Habit, 'name' | 'icon' | 'days' | 'reminderTime' | 'routineId'>
>;

export function updateHabit(id: string, patch: HabitPatch): Promise<void> {
  return patchRow<Habit>('habits', id, (h) => {
    const next: Partial<Habit> = { ...patch };
    if (patch.name !== undefined) next.name = cleanName(patch.name, h.name);
    if (patch.days) next.days = [...new Set(patch.days)].sort((a, b) => a - b);
    return next;
  });
}

/** Hides a habit from the days without losing its history. */
export function archiveHabit(id: string): Promise<void> {
  return patchRow<Habit>('habits', id, () => ({ archived: true }));
}

export async function moveHabit(id: string, dir: -1 | 1): Promise<void> {
  const habit = await db.habits.get(id);
  if (!habit) return;
  const siblings = (
    await db.habits
      .filter((h) => !h.deletedAt && !h.archived && h.routineId === habit.routineId)
      .toArray()
  ).sort(byPosition);
  await swap('habits', siblings, id, dir);
}

/** Checks or unchecks a habit for a day. One row per habit and day: unchecking soft-deletes it. */
export async function toggleHabitLog(habitId: string, date: string): Promise<void> {
  const id = uuidv5(`${habitId}:${date}`, HABIT_NAMESPACE);
  const existing = await db.habitLogs.get(id);
  if (existing && !existing.deletedAt) {
    await patchRow<HabitLog>('habit_logs', id, () => ({ deletedAt: now() }));
    return;
  }
  const at = now();
  const log: HabitLog = existing
    ? { ...existing, deletedAt: null, clientUpdatedAt: at }
    : { ...base(), id, habitId, date };
  await saveRow('habit_logs', log);
}

/* ---------- A day ---------- */

export type DayHabit = { habit: Habit; done: boolean; streak: number; week: Array<boolean | null> };
export type DayHabitGroup = { routine: Routine | null; habits: DayHabit[] };

/**
 * Habits grouped by routine in order, habits without a routine last, with their state on `date`.
 * `day`: only the habits planned that day, empty groups left out. `all`: every habit and routine.
 */
export async function listHabitGroups(
  date: string,
  scope: 'day' | 'all' = 'day',
): Promise<DayHabitGroup[]> {
  const routines = await liveRoutines();
  const habits = (
    await db.habits
      .filter((h) => !h.deletedAt && !h.archived && (scope === 'all' || isScheduled(h, date)))
      .toArray()
  ).sort(byPosition);
  const logs = await db.habitLogs
    .where('habitId')
    .anyOf(habits.map((h) => h.id))
    .filter((l) => !l.deletedAt)
    .toArray();
  const doneBy = new Map<string, Set<string>>();
  for (const l of logs) {
    if (!doneBy.has(l.habitId)) doneBy.set(l.habitId, new Set());
    doneBy.get(l.habitId)!.add(l.date);
  }
  const rows = habits.map((habit): DayHabit => {
    const done = doneBy.get(habit.id) ?? new Set<string>();
    return {
      habit,
      done: done.has(date),
      streak: streakOf(habit, done, date),
      // Today not done yet is « not yet », not « missed ».
      week: lastDays(habit, done, date, 7).map((d) =>
        d.state === 'done' ? true : d.state === 'skip' || d.today ? null : false,
      ),
    };
  });
  const known = new Set(routines.map((r) => r.id));
  const groups: DayHabitGroup[] = routines.map((routine) => ({
    routine,
    habits: rows.filter((r) => r.habit.routineId === routine.id),
  }));
  groups.push({
    routine: null,
    habits: rows.filter((r) => !r.habit.routineId || !known.has(r.habit.routineId)),
  });
  return scope === 'all'
    ? groups.filter((g) => g.routine || g.habits.length > 0)
    : groups.filter((g) => g.habits.length > 0);
}

export const listDayHabits = (date: string) => listHabitGroups(date, 'day');

export function useDayHabits(date: string): DayHabitGroup[] | undefined {
  return useLiveQuery(() => listHabitGroups(date, 'day'), [date]);
}

export function useAllHabits(date: string): DayHabitGroup[] | undefined {
  return useLiveQuery(() => listHabitGroups(date, 'all'), [date]);
}

export function useHabit(id: string): Habit | undefined {
  return useLiveQuery(() => db.habits.get(id), [id]);
}

export function useRoutine(id: string): Routine | undefined {
  return useLiveQuery(() => db.routines.get(id), [id]);
}

export function useRoutines(): Routine[] | undefined {
  return useLiveQuery(() => liveRoutines(), []);
}

/** The days a habit was done, for its history grid. */
export function useHabitDoneDates(id: string): Set<string> | undefined {
  return useLiveQuery(
    async () =>
      new Set(
        (await db.habitLogs.where('habitId').equals(id).toArray())
          .filter((l) => !l.deletedAt)
          .map((l) => l.date),
      ),
    [id],
  );
}
