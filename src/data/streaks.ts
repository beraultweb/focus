import { addDays, localDate } from '../lib/dates';
import { isoWeekday } from './recurrence';
import type { Habit } from './types';

/** Is the habit planned on this day? No days chosen means every day. */
export function isScheduled(habit: Habit, date: string): boolean {
  return habit.days.length === 0 || habit.days.includes(isoWeekday(date));
}

const createdOn = (habit: Habit) => localDate(new Date(habit.createdAt));

/**
 * Scheduled days done in a row, counting back from today. Today not done yet does not break
 * the streak (the day is not over); days the habit is not planned are skipped.
 */
export function streakOf(habit: Habit, doneDates: Set<string>, today: string): number {
  const first = createdOn(habit);
  let day = doneDates.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (day >= first || doneDates.has(day)) {
    if (isScheduled(habit, day)) {
      if (!doneDates.has(day)) break;
      count++;
    }
    day = addDays(day, -1);
  }
  return count;
}

export type DayMark = { date: string; state: 'done' | 'missed' | 'skip'; today: boolean };

/** The last `n` days, oldest first, for the streak grid. `skip` = not planned that day. */
export function lastDays(
  habit: Habit,
  doneDates: Set<string>,
  today: string,
  n: number,
): DayMark[] {
  const first = createdOn(habit);
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(today, i - n + 1);
    const state: DayMark['state'] = doneDates.has(date)
      ? 'done'
      : !isScheduled(habit, date) || date < first
        ? 'skip'
        : 'missed';
    return { date, state, today: date === today };
  });
}
