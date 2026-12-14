import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, localDate } from '../lib/dates';
import { newId } from '../lib/id';
import { db } from './db';
import type { Task } from './types';
import { patchRow, saveRow } from './write';

/** Same limit as the check constraint on public.tasks.title. */
export const TITLE_MAX = 500;

const now = () => new Date().toISOString();

let lastPosition = 0;
/** Increasing position so new tasks go last, even when created in the same millisecond. */
function nextPosition(): number {
  lastPosition = Math.max(Date.now(), lastPosition + 1);
  return lastPosition;
}

const save = (task: Task) => saveRow('tasks', task);
const update = (id: string, change: (t: Task) => Partial<Task>) =>
  patchRow<Task>('tasks', id, change);

/** A place after every task of the project, so a task added or moved in goes last. */
export async function nextProjectPosition(projectId: string): Promise<number> {
  const rows = await db.tasks.where('projectId').equals(projectId).toArray();
  return rows.reduce((max, t) => Math.max(max, t.projectPosition ?? 0), 0) + 1;
}

/** At most this many priorities per day (spec §2). */
export const PRIORITY_MAX = 3;

/** Priorities of a day that hold a slot: open or done, not dropped, not deleted. */
async function prioritiesOn(date: string, exceptId?: string): Promise<number> {
  return db.tasks
    .where('date')
    .equals(date)
    .filter((t) => t.isPriority && !t.deletedAt && t.status !== 'dropped' && t.id !== exceptId)
    .count();
}

/**
 * The first day a task was planned for: set by its first date, kept when it is pushed back,
 * moved to an earlier date when brought forward, and cleared when it goes back to « Un jour ».
 * Planned by hand for a day after today, it starts over from that day: the coach counts the days
 * from when it was meant to be done, and postpones are counted apart (postponed_count).
 */
export function plannedOnAfter(
  before: { plannedOn: string | null },
  date: string | null,
  opts: { postponed?: boolean } = {},
): string | null {
  if (date === null) return null;
  if (!opts.postponed && date > localDate()) return date;
  return before.plannedOn && before.plannedOn < date ? before.plannedOn : date;
}

/**
 * Creates a task. A task without a day goes on its deadline's day (spec §5.3). A star on a task
 * without a day plans it for today. A star asked for on a day that already has three priorities
 * is not given, and the task keeps the day it would have had: callers compare task.isPriority
 * with what they asked to tell the user.
 */
export async function createTask(input: {
  title: string;
  date: string | null;
  time?: string | null;
  isPriority?: boolean;
  deadlineAt?: string | null;
  projectId?: string | null;
  evening?: boolean;
}): Promise<Task> {
  const ts = now();
  let date = input.date ?? (input.deadlineAt ? localDate(new Date(input.deadlineAt)) : null);
  let isPriority = false;
  if (input.isPriority) {
    const starDay = date ?? localDate();
    if ((await prioritiesOn(starDay)) < PRIORITY_MAX) {
      date = starDay;
      isPriority = true;
    }
  }
  const task: Task = {
    id: newId(),
    userId: null,
    title: input.title.trim().slice(0, TITLE_MAX),
    note: null,
    date,
    time: input.time ?? null,
    deadlineAt: input.deadlineAt ?? null,
    needsPrep: false,
    isPriority,
    estimateMin: null,
    status: 'open',
    doneAt: null,
    position: nextPosition(),
    recurrence: null,
    templateId: null,
    postponedCount: 0,
    projectId: input.projectId ?? null,
    projectPosition: input.projectId ? await nextProjectPosition(input.projectId) : null,
    weekOf: null,
    evening: input.evening ?? false,
    plannedOn: date,
    createdAt: ts,
    updatedAt: null,
    clientUpdatedAt: ts,
    deletedAt: null,
  };
  await save(task);
  return task;
}

export function toggleTask(id: string): Promise<void> {
  return update(id, (t) =>
    t.status === 'done' ? { status: 'open', doneAt: null } : { status: 'done', doneAt: now() },
  );
}

/** Marks a task done; one already done or dropped is left as it is. */
export function completeTask(id: string): Promise<void> {
  return update(id, (t) => (t.status === 'open' ? { status: 'done', doneAt: now() } : {}));
}

export function deleteTask(id: string): Promise<void> {
  return update(id, () => ({ deletedAt: now() }));
}

export type TaskPatch = Partial<
  Pick<
    Task,
    | 'title'
    | 'note'
    | 'date'
    | 'time'
    | 'deadlineAt'
    | 'needsPrep'
    | 'estimateMin'
    | 'recurrence'
    | 'evening'
  >
>;

/**
 * Edits a task. A deadline on a task without a day plans it for the deadline's day (spec §5.3);
 * removing the deadline also removes « à préparer la veille ».
 */
export async function updateTask(id: string, patch: TaskPatch): Promise<void> {
  const before = await db.tasks.get(id);
  if (!before) return;
  let target = patch.date !== undefined ? patch.date : before.date;
  if (patch.deadlineAt && target === null) target = localDate(new Date(patch.deadlineAt));
  const dropStar = await losesStar(before, target);
  return update(id, (t) => {
    const next: Partial<Task> = { ...patch };
    if (patch.title !== undefined) next.title = patch.title.trim().slice(0, TITLE_MAX) || t.title;
    if (target !== t.date) {
      next.date = target;
      next.plannedOn = plannedOnAfter(t, target);
    }
    // Given a day, taken off its day, or made repeating: it leaves the week it was picked for.
    if (target !== t.date || patch.recurrence) next.weekOf = null;
    // « Ce soir » lasts until the task gets an hour or another day.
    if (patch.time || (target !== t.date && patch.evening === undefined)) next.evening = false;
    // A template has no deadline of its own (the field is hidden for it).
    if (patch.recurrence) next.deadlineAt = null;
    if (patch.deadlineAt === null || patch.recurrence) next.needsPrep = false;
    if (dropStar) next.isPriority = false;
    return next;
  });
}

/**
 * A priority keeps its star only on a day: one moved to the inbox, made repeating, or moved to
 * a day that already has three priorities loses it (the server would refuse a fourth).
 */
async function losesStar(t: Task, date: string | null): Promise<boolean> {
  if (!t.isPriority || date === t.date) return false;
  return date === null || (await prioritiesOn(date, t.id)) >= PRIORITY_MAX;
}

/**
 * Stars or unstars a task. A star on a day that already has three priorities is refused.
 * A task without a day is planned for today when it becomes a priority.
 */
export async function setPriority(id: string, on: boolean): Promise<'ok' | 'limit'> {
  const t = await db.tasks.get(id);
  if (!t) return 'ok';
  if (!on) {
    if (t.isPriority) await update(id, () => ({ isPriority: false }));
    return 'ok';
  }
  if (t.isPriority) return 'ok';
  const date = t.date ?? localDate();
  if ((await prioritiesOn(date, id)) >= PRIORITY_MAX) return 'limit';
  await update(id, (cur) => ({ isPriority: true, date, plannedOn: plannedOnAfter(cur, date) }));
  return 'ok';
}

/** « Abandonner » : the task stays in history but leaves the day and its percentage. */
export function dropTask(id: string): Promise<void> {
  return update(id, () => ({ status: 'dropped' }));
}

/** Plans a task on another day (null = inbox); `postponed` counts it as pushed back once. */
export async function moveTask(
  id: string,
  date: string | null,
  opts: { postponed?: boolean } = {},
): Promise<void> {
  const before = await db.tasks.get(id);
  if (!before) return;
  const dropStar = await losesStar(before, date);
  return update(id, (t) => ({
    date,
    plannedOn: plannedOnAfter(t, date, opts),
    // Planned on a day or sent back to À trier: the task leaves the week it was picked for.
    weekOf: null,
    evening: false,
    ...(dropStar ? { isPriority: false } : {}),
    ...(opts.postponed ? { postponedCount: (t.postponedCount ?? 0) + 1 } : {}),
  }));
}

const byPosition = (a: Task, b: Task) => a.position - b.position;

/**
 * « À décider » in the evening review: open tasks planned up to that day, oldest first. They
 * never move on their own. A repeating task's copies are left out: it comes back by itself.
 */
export async function listUndecided(day: string): Promise<Task[]> {
  const rows = await db.tasks
    .where('date')
    .belowOrEqual(day)
    .filter((t) => t.status === 'open' && !t.deletedAt && t.templateId === null)
    .toArray();
  return rows.sort((a, b) => (a.date! < b.date! ? -1 : a.date! > b.date! ? 1 : byPosition(a, b)));
}

/** Open tasks of past days, waiting for a decision. */
export function listOverdueTasks(today: string): Promise<Task[]> {
  return listUndecided(addDays(today, -1));
}

/**
 * « À venir » : open tasks with a deadline within 7 days, or already passed, that Today does not
 * show elsewhere (planned today, or on a past day in « Pas encore fait »). Templates are left out.
 */
export async function listUpcomingTasks(today: string): Promise<Task[]> {
  const last = addDays(today, 7);
  const rows = await db.tasks
    .filter((t) => {
      if (t.status !== 'open' || t.deletedAt || !t.deadlineAt) return false;
      if (t.recurrence !== null || (t.date !== null && t.date <= today)) return false;
      return localDate(new Date(t.deadlineAt)) <= last;
    })
    .toArray();
  return rows.sort((a, b) => Date.parse(a.deadlineAt!) - Date.parse(b.deadlineAt!));
}

export async function listDayTasks(date: string): Promise<Task[]> {
  const rows = await db.tasks.where('date').equals(date).toArray();
  return rows.filter((t) => !t.deletedAt).sort(byPosition);
}

/** « Demain » and « Plus tard » on Today: tasks planned after today, by day, never dropped. */
export async function listLaterTasks(today: string): Promise<Task[]> {
  const rows = await db.tasks
    .where('date')
    .above(today)
    .filter((t) => !t.deletedAt && t.status !== 'dropped')
    .toArray();
  return rows.sort((a, b) => (a.date! < b.date! ? -1 : a.date! > b.date! ? 1 : byPosition(a, b)));
}

/** « Fait aujourd'hui » in the review: the tasks of that day that are done. */
export async function listDoneOn(day: string): Promise<Task[]> {
  return (await listDayTasks(day)).filter((t) => t.status === 'done');
}

export async function listInboxTasks(): Promise<Task[]> {
  // A task whose project is gone, or not synced here yet, stays in sight in « À trier ». So does
  // a repeating task's copy taken off its day: the project page lists neither copies nor templates.
  const live = new Set((await db.projects.filter((p) => !p.deletedAt).toArray()).map((p) => p.id));
  const rows = await db.tasks
    .filter(
      (t) =>
        t.date === null &&
        !t.deletedAt &&
        t.recurrence === null &&
        (t.projectId === null || !live.has(t.projectId) || t.templateId !== null),
    )
    .toArray();
  return rows.sort(byPosition);
}

/** Repeating tasks (the templates their daily occurrences are made from). */
export async function listTemplates(): Promise<Task[]> {
  const rows = await db.tasks
    .filter((t) => t.date === null && !t.deletedAt && t.recurrence !== null)
    .toArray();
  return rows.sort(byPosition);
}

export function useTemplates(): Task[] | undefined {
  return useLiveQuery(() => listTemplates(), []);
}

export function useDayTasks(date: string): Task[] | undefined {
  return useLiveQuery(() => listDayTasks(date), [date]);
}

export function useLaterTasks(today: string): Task[] | undefined {
  return useLiveQuery(() => listLaterTasks(today), [today]);
}

export function useDoneOn(day: string): Task[] | undefined {
  return useLiveQuery(() => listDoneOn(day), [day]);
}

export function useInboxTasks(): Task[] | undefined {
  return useLiveQuery(() => listInboxTasks(), []);
}

export function useUndecided(day: string): Task[] | undefined {
  return useLiveQuery(() => listUndecided(day), [day]);
}

export function useOverdueTasks(today: string): Task[] | undefined {
  return useLiveQuery(() => listOverdueTasks(today), [today]);
}

export function useUpcomingTasks(today: string): Task[] | undefined {
  return useLiveQuery(() => listUpcomingTasks(today), [today]);
}
