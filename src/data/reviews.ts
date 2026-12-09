import { useLiveQuery } from 'dexie-react-hooks';
import { v5 as uuidv5 } from 'uuid';
import { addDays } from '../lib/dates';
import { postponeDate, reviewSummary } from '../lib/review';
import { db } from './db';
import { focusMinutesOn } from './focus';
import { listDayHabits } from './habits';
import { listDayTasks, listUndecided, moveTask } from './tasks';
import type { DayReview, ReviewSummary, Task } from './types';
import { patchRow, saveRow } from './write';

const REVIEW_NAMESPACE = '3d9a6c1e-5b7f-4a28-9e0d-8c2f4b6a1e53';

/** One review per user and day: two devices validating offline write the same row. */
export function reviewId(date: string): string {
  return uuidv5(`${localStorage.getItem('focus.lastUserId') ?? 'demo'}:${date}`, REVIEW_NAMESPACE);
}

/** The validated review of a day, if any. */
async function findReview(date: string): Promise<DayReview | undefined> {
  return db.dayReviews
    .where('date')
    .equals(date)
    .filter((r) => !r.deletedAt)
    .first();
}

/** « Reporter » : to the day after the reviewed one (never before today), counted once. */
export function postponeTask(id: string, reviewDay: string, today: string): Promise<void> {
  return moveTask(id, postponeDate(reviewDay, today), { postponed: true });
}

/** « Replanifier » : any day or the inbox; counted when it goes later or back to the inbox. */
export async function rescheduleTask(id: string, date: string | null): Promise<void> {
  const before = await db.tasks.get(id);
  if (!before) return;
  const later = date === null || (before.date !== null && date > before.date);
  return moveTask(id, date, { postponed: later });
}

const movedKey = (date: string) => `focus.reviewMoved:${date}`;

/**
 * The day's tasks sent to another day during its review, kept on this device until the review
 * is validated: they still count as planned and not done that day.
 */
export function loadMoved(date: string): Task[] {
  try {
    const raw = localStorage.getItem(movedKey(date));
    return raw ? (JSON.parse(raw) as Task[]) : [];
  } catch {
    return [];
  }
}

export function saveMoved(date: string, tasks: Task[]): void {
  localStorage.setItem(movedKey(date), JSON.stringify(tasks));
  // Forget the lists of days more than a week old that were never validated.
  const oldest = movedKey(addDays(date, -7));
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k?.startsWith('focus.reviewMoved:') && k < oldest) localStorage.removeItem(k);
  }
}

/** Closes a day. A review already validated is never rewritten. */
export async function validateReview(date: string, summary: ReviewSummary): Promise<void> {
  if (await findReview(date)) return;
  const id = reviewId(date);
  const old = await db.dayReviews.get(id);
  const ts = new Date().toISOString();
  const review: DayReview = {
    id,
    userId: old?.userId ?? null,
    date,
    validatedAt: ts,
    plannedAt: null,
    summary,
    createdAt: old?.createdAt ?? ts,
    updatedAt: null,
    clientUpdatedAt: ts,
    deletedAt: null,
  };
  await saveRow('day_reviews', review);
  localStorage.removeItem(movedKey(date));
}

/** Notes that the next day was planned after the review (once). */
export async function markPlanned(date: string): Promise<void> {
  const review = await findReview(date);
  if (!review || review.plannedAt) return;
  await patchRow<DayReview>('day_reviews', review.id, (r) =>
    r.plannedAt ? {} : { plannedAt: new Date().toISOString() },
  );
}

/**
 * « C'est prêt » : the tasks not finished by `day` go to `next` (counted once as postponed),
 * then the day is closed with `summary`, taken before they left, and its next day is planned.
 */
export async function closeDay(day: string, summary: ReviewSummary, next: string): Promise<void> {
  for (const t of await listUndecided(day)) await moveTask(t.id, next, { postponed: true });
  await validateReview(day, summary);
  await markPlanned(day);
}

export function useReview(date: string): DayReview | null | undefined {
  return useLiveQuery(async () => (await findReview(date)) ?? null, [date]);
}

/**
 * The live summary of a day, as it would be validated now. `moved` are the day's tasks sent
 * to another day during the review: they still count as planned and not done that day.
 */
export function useDaySummary(date: string, moved: Task[] = []): ReviewSummary | undefined {
  return useLiveQuery(async () => {
    const [onDay, groups, sessions] = await Promise.all([
      listDayTasks(date),
      listDayHabits(date),
      db.focusSessions.toArray(),
    ]);
    const ids = new Set(onDay.map((t) => t.id));
    const tasks = [...onDay, ...moved.filter((t) => !ids.has(t.id))];
    const habits = groups.flatMap((g) => g.habits);
    return reviewSummary(tasks, habits, focusMinutesOn(date, sessions, new Date()));
  }, [date, moved]);
}
