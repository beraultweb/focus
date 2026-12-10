import type { Task } from '../data/types';
import { pickReviewDay, postponeDate, reviewDay, reviewSummary } from './review';

const task = (over: Partial<Task>): Task => ({
  id: crypto.randomUUID(),
  userId: null,
  title: 't',
  note: null,
  date: '2026-12-07',
  time: null,
  deadlineAt: null,
  needsPrep: false,
  isPriority: false,
  estimateMin: null,
  status: 'open',
  doneAt: null,
  position: 0,
  recurrence: null,
  templateId: null,
  postponedCount: 0,
  projectId: null,
  projectPosition: null,
  weekOf: null,
  evening: false,
  plannedOn: null,
  createdAt: '',
  updatedAt: null,
  clientUpdatedAt: '',
  deletedAt: null,
  ...over,
});

test('the review day ends at 4 am', () => {
  expect(reviewDay(new Date(2026, 11, 8, 0, 30))).toBe('2026-12-07');
  expect(reviewDay(new Date(2026, 11, 8, 3, 59))).toBe('2026-12-07');
  expect(reviewDay(new Date(2026, 11, 8, 4, 0))).toBe('2026-12-08');
  expect(reviewDay(new Date(2026, 11, 7, 21, 0))).toBe('2026-12-07');
});

test('postponing never lands in the past', () => {
  expect(postponeDate('2026-12-07', '2026-12-07')).toBe('2026-12-08');
  expect(postponeDate('2026-12-07', '2026-12-08')).toBe('2026-12-08');
  expect(postponeDate('2026-12-05', '2026-12-08')).toBe('2026-12-08');
});

test('yesterday comes first only when it is unvalidated and has tasks left', () => {
  expect(pickReviewDay('2026-12-08', false, 2)).toBe('2026-12-07');
  expect(pickReviewDay('2026-12-08', true, 2)).toBe('2026-12-08');
  expect(pickReviewDay('2026-12-08', false, 0)).toBe('2026-12-08');
});

test('the summary of a day', () => {
  const tasks = [
    task({ status: 'done', isPriority: true }),
    task({ status: 'done' }),
    task({ isPriority: true }),
    task({ status: 'dropped', isPriority: true }),
  ];
  expect(reviewSummary(tasks, [{ done: true }, { done: false }], 75)).toEqual({
    percent: 60,
    done: 3,
    total: 5,
    priorities: { done: 1, total: 2 },
    focusMin: 75,
    habits: { done: 1, total: 2 },
  });
  expect(reviewSummary([], [], 0).percent).toBeNull();
});
