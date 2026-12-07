import { useLiveQuery } from 'dexie-react-hooks';
import { v5 as uuidv5 } from 'uuid';
import { postponeDate, reviewSummary } from '../lib/review';
import { db } from './db';
import { focusMinutesOn } from './focus';
import { listDayHabits } from './habits';
import { listDayTasks, moveTask } from './tasks';
import type { DayReview, ReviewSummary } from './types';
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
}

/** Notes that the next day was planned after the review (once). */
export async function markPlanned(date: string): Promise<void> {
  const review = await findReview(date);
  if (!review || review.plannedAt) return;
  await patchRow<DayReview>('day_reviews', review.id, (r) =>
    r.plannedAt ? {} : { plannedAt: new Date().toISOString() },
  );
}

export function useReview(date: string): DayReview | null | undefined {
  return useLiveQuery(async () => (await findReview(date)) ?? null, [date]);
}

/** The live summary of a day, as it would be validated now. */
export function useDaySummary(date: string): ReviewSummary | undefined {
  return useLiveQuery(async () => {
    const [tasks, groups, sessions] = await Promise.all([
      listDayTasks(date),
      listDayHabits(date),
      db.focusSessions.toArray(),
    ]);
    const habits = groups.flatMap((g) => g.habits);
    return reviewSummary(tasks, habits, focusMinutesOn(date, sessions, new Date()));
  }, [date]);
}
