import { useLiveQuery } from 'dexie-react-hooks';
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

export async function createTask(input: {
  title: string;
  date: string | null;
  isPriority?: boolean;
}): Promise<Task> {
  const ts = now();
  const task: Task = {
    id: newId(),
    userId: null,
    title: input.title.trim().slice(0, TITLE_MAX),
    note: null,
    date: input.date,
    time: null,
    deadlineAt: null,
    needsPrep: false,
    isPriority: input.isPriority ?? false,
    estimateMin: null,
    status: 'open',
    doneAt: null,
    position: nextPosition(),
    recurrence: null,
    templateId: null,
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

export function deleteTask(id: string): Promise<void> {
  return update(id, () => ({ deletedAt: now() }));
}

const byPosition = (a: Task, b: Task) => a.position - b.position;

export async function listDayTasks(date: string): Promise<Task[]> {
  const rows = await db.tasks.where('date').equals(date).toArray();
  return rows.filter((t) => !t.deletedAt).sort(byPosition);
}

export async function listInboxTasks(): Promise<Task[]> {
  const rows = await db.tasks.filter((t) => t.date === null && !t.deletedAt).toArray();
  return rows.sort(byPosition);
}

export function useDayTasks(date: string): Task[] | undefined {
  return useLiveQuery(() => listDayTasks(date), [date]);
}

export function useInboxTasks(): Task[] | undefined {
  return useLiveQuery(() => listInboxTasks(), []);
}
