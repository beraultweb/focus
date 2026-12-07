import type { ReviewSummary, Task } from '../data/types';
import { addDays, localDate } from './dates';
import { dayProgress } from './progress';

/** A review day lasts until 4 h the next morning: a review at 0 h 30 is still yesterday's. */
export const REVIEW_DAY_END = '04:00';

const pad = (n: number) => String(n).padStart(2, '0');

/** The day an evening review at `now` is about. */
export function reviewDay(now: Date): string {
  const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const day = localDate(now);
  return hhmm < REVIEW_DAY_END ? addDays(day, -1) : day;
}

/** « Reporter » : the day after the reviewed day, never before today. */
export function postponeDate(reviewDay: string, today: string): string {
  const next = addDays(reviewDay, 1);
  return next < today ? today : next;
}

/** Yesterday's review comes first while it is not validated and still has tasks to decide. */
export function pickReviewDay(
  current: string,
  yesterdayValidated: boolean,
  olderUndecided: number,
): string {
  return !yesterdayValidated && olderUndecided > 0 ? addDays(current, -1) : current;
}

/** What the day looked like: the same count as Today's percentage, plus its details. */
export function reviewSummary(
  tasks: Task[],
  habits: Array<{ done: boolean }>,
  focusMin: number,
): ReviewSummary {
  const { done, total } = dayProgress(tasks, habits);
  const priorities = tasks.filter((t) => t.isPriority && t.status !== 'dropped' && !t.deletedAt);
  return {
    percent: total ? Math.round((done * 100) / total) : null,
    done,
    total,
    priorities: {
      done: priorities.filter((t) => t.status === 'done').length,
      total: priorities.length,
    },
    focusMin,
    habits: { done: habits.filter((h) => h.done).length, total: habits.length },
  };
}
