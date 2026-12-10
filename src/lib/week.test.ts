import type { ReviewSummary } from '../data/types';
import { formatWeekRange, mondayOf, weekDays, weekSummary, weekToReview } from './week';

test('a week starts on Monday', () => {
  expect(mondayOf('2026-12-13')).toBe('2026-12-07'); // Sunday
  expect(mondayOf('2026-12-07')).toBe('2026-12-07');
  expect(weekDays('2026-12-07')).toEqual([
    '2026-12-07',
    '2026-12-08',
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
    '2026-12-12',
    '2026-12-13',
  ]);
  expect(formatWeekRange('2026-12-07')).toBe('7 → 13 décembre');
  expect(formatWeekRange('2026-12-28')).toBe('28 décembre → 3 janvier');
});

test('the week review is due on Sunday, then as a catch-up until it is done', () => {
  expect(weekToReview('2026-12-13', false, false)).toBe('2026-12-07'); // Sunday
  expect(weekToReview('2026-12-13', false, true)).toBeNull(); // done
  expect(weekToReview('2026-12-16', false, false)).toBe('2026-12-07'); // Wednesday, last week open
  expect(weekToReview('2026-12-16', true, false)).toBeNull();
  // Sunday with this week done: last week is not brought back.
  expect(weekToReview('2026-12-20', false, true)).toBeNull();
});

const day = (over: Partial<ReviewSummary>): ReviewSummary => ({
  percent: null,
  done: 0,
  total: 0,
  priorities: { done: 0, total: 0 },
  focusMin: 0,
  habits: { done: 0, total: 0 },
  ...over,
});

test('the week adds up its days', () => {
  const s = weekSummary([
    day({ priorities: { done: 2, total: 3 }, focusMin: 50, habits: { done: 3, total: 4 } }),
    day({ priorities: { done: 1, total: 3 }, focusMin: 25, habits: { done: 1, total: 4 } }),
    day({}),
  ]);
  expect(s).toEqual({ priorities: { done: 3, total: 6 }, focusMin: 75, habitsPercent: 50 });
  expect(weekSummary([day({})]).habitsPercent).toBeNull();
});
