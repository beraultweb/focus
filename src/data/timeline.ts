// Reads and writes of the timeline: placing a task at an hour, « Encore 15 min », « Plus tard
// aujourd'hui », « Demain », and a day split into what is placed and what waits.
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, localDate } from '../lib/dates';
import { blockOf, extendPlan } from '../lib/timeline';
import { db } from './db';
import { listDayHabits, type DayHabitGroup } from './habits';
import { listDayTasks, moveTask, updateTask } from './tasks';
import type { FocusSession, Task } from './types';

/** Places a task at an hour (null: back to « À placer »), with its duration when given. */
export function placeTask(id: string, time: string | null, estimateMin?: number): Promise<void> {
  return updateTask(id, estimateMin === undefined ? { time } : { time, estimateMin });
}

/** « Encore 15 min »: the task lasts 15 min more, and the open blocks it would overlap move. */
export async function extendTask(id: string): Promise<void> {
  const task = await db.tasks.get(id);
  if (!task?.date || !task.time) return;
  const blocks = (await listDayTasks(task.date))
    .filter((t) => t.time && (t.id === id || t.status === 'open'))
    .map((t) => ({ id: t.id, ...blockOf({ time: t.time!, estimateMin: t.estimateMin }) }));
  const plan = extendPlan(blocks, id);
  await updateTask(id, { estimateMin: plan.estimateMin });
  for (const m of plan.moves) await updateTask(m.id, { time: m.time });
}

/** « Plus tard aujourd'hui »: the task loses its hour and waits in « À placer ». */
export function laterToday(id: string): Promise<void> {
  return updateTask(id, { time: null });
}

/** « Demain »: the task goes to the next day, with no hour, counted as postponed. */
export async function tomorrowTask(id: string): Promise<void> {
  const task = await db.tasks.get(id);
  if (!task) return;
  await updateTask(id, { time: null });
  await moveTask(id, addDays(task.date ?? localDate(), 1), { postponed: true });
}

export interface TimelineDay {
  /** Tasks at an hour, done ones too, by hour. */
  placed: Task[];
  /** Open tasks with no hour, not for tonight. */
  unplaced: Task[];
  /** Open tasks for tonight, with no hour yet. */
  evening: Task[];
  habits: DayHabitGroup[];
  /** Focus sessions started that day. */
  sessions: FocusSession[];
}

export async function listTimelineDay(day: string): Promise<TimelineDay> {
  const tasks = (await listDayTasks(day)).filter((t) => t.status !== 'dropped');
  const open = tasks.filter((t) => t.status === 'open' && !t.time);
  const sessions = (await db.focusSessions.toArray()).filter(
    (s) => !s.deletedAt && localDate(new Date(s.startedAt)) === day,
  );
  return {
    placed: tasks
      .filter((t) => t.time)
      .sort((a, b) => a.time!.localeCompare(b.time!) || a.position - b.position),
    unplaced: open.filter((t) => !t.evening),
    evening: open.filter((t) => t.evening),
    habits: await listDayHabits(day),
    sessions,
  };
}

export function useTimelineDay(day: string): TimelineDay | undefined {
  return useLiveQuery(() => listTimelineDay(day), [day]);
}
