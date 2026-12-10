import type { Task } from '../data/types';
import { dayProgress, groupByTimeOfDay } from './progress';

const task = (over: Partial<Task>): Task => ({
  id: crypto.randomUUID(),
  userId: null,
  title: 't',
  note: null,
  date: '2026-12-05',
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

test('progress counts done tasks over planned tasks', () => {
  const tasks = [task({ status: 'done' }), task({}), task({ status: 'dropped' })];
  expect(dayProgress(tasks, [])).toEqual({ done: 1, total: 2 });
  expect(dayProgress(tasks, [{ done: true }, { done: false }])).toEqual({ done: 2, total: 4 });
  expect(dayProgress([], [])).toEqual({ done: 0, total: 0 });
});

test('groups by time of day, empty groups hidden', () => {
  const groups = groupByTimeOfDay([
    task({ title: 'soir', time: '18:00' }),
    task({ title: 'libre' }),
    task({ title: 'matin', time: '11:59' }),
    task({ title: 'aprem', time: '12:00' }),
  ]);
  expect(groups.map((g) => [g.label, g.tasks.map((t) => t.title)])).toEqual([
    ['À tout moment', ['libre']],
    ['Matin', ['matin']],
    ['Après-midi', ['aprem']],
    ['Soir', ['soir']],
  ]);
  expect(groupByTimeOfDay([task({ time: '08:00' })]).map((g) => g.label)).toEqual(['Matin']);
});

test('an evening task without an hour sits in « Soir »', () => {
  const groups = groupByTimeOfDay([task({ title: 'linge', evening: true }), task({ title: 'x' })]);
  expect(groups.map((g) => [g.label, g.tasks.map((t) => t.title)])).toEqual([
    ['À tout moment', ['x']],
    ['Soir', ['linge']],
  ]);
});
