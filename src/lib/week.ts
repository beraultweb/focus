import { isoWeekday } from '../../supabase/functions/_shared/recurrence.ts';
import type { ReviewSummary } from '../data/types';
import { addDays } from './dates';
import { formatDayParts } from './format';

/** The Monday of the week (Monday to Sunday) a day belongs to. */
export function mondayOf(day: string): string {
  return addDays(day, 1 - isoWeekday(day));
}

/** The 7 days of the week starting on `monday`. */
export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** « 7 → 13 décembre », or « 28 décembre → 3 janvier » across two months. */
export function formatWeekRange(monday: string): string {
  const first = formatDayParts(monday).dayMonth;
  const last = formatDayParts(addDays(monday, 6)).dayMonth;
  const sameMonth = first.split(' ')[1] === last.split(' ')[1];
  return `${sameMonth ? first.split(' ')[0] : first} → ${last}`;
}

/**
 * The week whose review is due on `reviewDay`, by its Monday, or null: the week that ends on a
 * Sunday, then, while it is not done, the week before as a catch-up (one week back only).
 */
export function weekToReview(
  reviewDay: string,
  lastWeekValidated: boolean,
  thisWeekValidated: boolean,
): string | null {
  const monday = mondayOf(reviewDay);
  if (isoWeekday(reviewDay) === 7) return thisWeekValidated ? null : monday;
  return lastWeekValidated ? null : addDays(monday, -7);
}

/** The week's totals, from its days' summaries. */
export function weekSummary(days: ReviewSummary[]): {
  priorities: { done: number; total: number };
  focusMin: number;
  habitsPercent: number | null;
} {
  const sum = (f: (d: ReviewSummary) => number) => days.reduce((n, d) => n + f(d), 0);
  const habitsTotal = sum((d) => d.habits.total);
  return {
    priorities: { done: sum((d) => d.priorities.done), total: sum((d) => d.priorities.total) },
    focusMin: sum((d) => d.focusMin),
    habitsPercent: habitsTotal ? Math.round((sum((d) => d.habits.done) * 100) / habitsTotal) : null,
  };
}
