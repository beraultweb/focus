import type { Habit } from './types';
import { lastDays, streakOf } from './streaks';

// 2026-12-07 is a Monday.
const habit = (days: number[]): Habit => ({
  id: 'h',
  userId: null,
  createdAt: '2026-11-01T08:00:00.000Z',
  updatedAt: null,
  clientUpdatedAt: '2026-11-01T08:00:00.000Z',
  deletedAt: null,
  name: 'Lire',
  icon: null,
  days,
  reminderTime: null,
  routineId: null,
  position: 1,
  archived: false,
});

test('streak skips unscheduled days and survives an unchecked today', () => {
  // Mon, Wed, Fri. Today is Mon 14 (not done yet); done Fri 11, Wed 9, Mon 7.
  const h = habit([1, 3, 5]);
  const done = new Set(['2026-12-07', '2026-12-09', '2026-12-11']);
  expect(streakOf(h, done, '2026-12-14')).toBe(3);
  done.add('2026-12-14');
  expect(streakOf(h, done, '2026-12-14')).toBe(4);
  // Every day (days empty): three days in a row up to yesterday.
  expect(
    streakOf(habit([]), new Set(['2026-12-11', '2026-12-12', '2026-12-13']), '2026-12-14'),
  ).toBe(3);
});

test('a missed scheduled day resets the streak', () => {
  const h = habit([1, 3, 5]);
  // Wed 9 missed: only Fri 11 counts.
  expect(streakOf(h, new Set(['2026-12-07', '2026-12-11']), '2026-12-14')).toBe(1);
  expect(streakOf(h, new Set(), '2026-12-14')).toBe(0);
});

test('lastDays marks done, missed and unscheduled days, oldest first', () => {
  const h = habit([1, 3, 5]);
  const days = lastDays(h, new Set(['2026-12-11']), '2026-12-14', 4);
  expect(days).toEqual([
    { date: '2026-12-11', state: 'done', today: false },
    { date: '2026-12-12', state: 'skip', today: false },
    { date: '2026-12-13', state: 'skip', today: false },
    { date: '2026-12-14', state: 'missed', today: true },
  ]);
});
