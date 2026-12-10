import { useLiveQuery } from 'dexie-react-hooks';
import { v5 as uuidv5 } from 'uuid';
import { addDays } from '../lib/dates';
import { reviewSummary } from '../lib/review';
import { mondayOf, weekDays } from '../lib/week';
import { db } from './db';
import { focusMinutesOn } from './focus';
import { listDayHabits } from './habits';
import { listDayTasks } from './tasks';
import type { ReviewSummary, Task, WeekReview } from './types';
import { patchRow, saveRow } from './write';

const WEEK_NAMESPACE = '5c1f8e2a-7d3b-4e69-a0f4-2b8d6c9e1a74';

/** One review per user and week: two devices validating offline write the same row. */
export function weekReviewId(monday: string): string {
  return uuidv5(
    `${localStorage.getItem('focus.lastUserId') ?? 'demo'}:week:${monday}`,
    WEEK_NAMESPACE,
  );
}

/**
 * « Cette semaine » on `day` : open tasks without a day picked for that day's week or an
 * earlier one. A task never leaves the list by itself when a new week starts.
 */
export async function listWeekTasks(day: string): Promise<Task[]> {
  const monday = mondayOf(day);
  const rows = await db.tasks
    .filter(
      (t) =>
        t.weekOf !== null &&
        t.weekOf <= monday &&
        t.date === null &&
        t.recurrence === null &&
        t.status === 'open' &&
        !t.deletedAt,
    )
    .toArray();
  return rows.sort((a, b) =>
    a.weekOf! < b.weekOf! ? -1 : a.weekOf! > b.weekOf! ? 1 : a.position - b.position,
  );
}

/** Picks a task for the week starting on `monday`, or takes it out of any week (null). */
export function setWeekOf(taskId: string, monday: string | null): Promise<void> {
  return patchRow<Task>('tasks', taskId, () => ({ weekOf: monday }));
}

async function findWeekReview(monday: string): Promise<WeekReview | undefined> {
  return db.weekReviews
    .where('weekOf')
    .equals(monday)
    .filter((r) => !r.deletedAt)
    .first();
}

/**
 * « C'est prêt » on the week starting `reviewed` : its unfinished tasks go on to the
 * `prepared` week, then the review is recorded (once).
 */
export async function closeWeek(reviewed: string, prepared: string): Promise<void> {
  for (const t of await listWeekTasks(addDays(prepared, -1))) await setWeekOf(t.id, prepared);
  if (await findWeekReview(reviewed)) return;
  const ts = new Date().toISOString();
  const review: WeekReview = {
    id: weekReviewId(reviewed),
    userId: null,
    weekOf: reviewed,
    validatedAt: ts,
    createdAt: ts,
    updatedAt: null,
    clientUpdatedAt: ts,
    deletedAt: null,
  };
  await saveRow('week_reviews', review);
}

export interface WeekDay {
  date: string;
  summary: ReviewSummary;
  /** The day's evening review was validated. */
  validated: boolean;
}

/** Each day of the week as it stands in the data, reviewed or not. */
export async function listWeekDays(monday: string, now: Date): Promise<WeekDay[]> {
  const days = weekDays(monday);
  const [sessions, reviews] = await Promise.all([
    db.focusSessions.toArray(),
    db.dayReviews
      .where('date')
      .between(days[0], days[6], true, true)
      .filter((r) => !r.deletedAt)
      .toArray(),
  ]);
  const validated = new Set(reviews.map((r) => r.date));
  return Promise.all(
    days.map(async (date) => {
      const [tasks, groups] = await Promise.all([listDayTasks(date), listDayHabits(date)]);
      const habits = groups.flatMap((g) => g.habits);
      return {
        date,
        summary: reviewSummary(tasks, habits, focusMinutesOn(date, sessions, now)),
        validated: validated.has(date),
      };
    }),
  );
}

export function useWeekDays(monday: string, now: Date): WeekDay[] | undefined {
  return useLiveQuery(() => listWeekDays(monday, now), [monday, now.getTime()]);
}

export function useWeekReview(monday: string): WeekReview | null | undefined {
  return useLiveQuery(async () => (await findWeekReview(monday)) ?? null, [monday]);
}

export function useWeekTasks(day: string): Task[] | undefined {
  return useLiveQuery(() => listWeekTasks(day), [day]);
}
