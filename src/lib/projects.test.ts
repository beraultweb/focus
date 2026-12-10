import type { FocusSession, Task } from '../data/types';
import { nextTasks, projectFocusMinutes, projectProgress } from './projects';

const task = (over: Partial<Task>): Task => ({
  id: crypto.randomUUID(),
  userId: null,
  title: 't',
  note: null,
  date: null,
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
  projectId: 'P',
  projectPosition: 0,
  weekOf: null,
  evening: false,
  plannedOn: null,
  createdAt: '',
  updatedAt: null,
  clientUpdatedAt: '',
  deletedAt: null,
  ...over,
});

const session = (taskIds: string[], over: Partial<FocusSession> = {}): FocusSession => ({
  id: crypto.randomUUID(),
  userId: null,
  taskIds,
  plannedMin: 50,
  breakMin: 10,
  startedAt: '2026-12-09T09:00:00.000Z',
  endsAt: '2026-12-09T09:50:00.000Z',
  pausedAt: null,
  focusS: 50 * 60,
  status: 'done',
  outcomeNote: null,
  createdAt: '',
  updatedAt: null,
  clientUpdatedAt: '',
  deletedAt: null,
  ...over,
});

const NOW = new Date('2026-12-09T12:00:00Z');

test('progress counts done over done and open, without dropped tasks or repeats', () => {
  const tasks = [
    task({ status: 'done' }),
    task({ status: 'done' }),
    task({}),
    task({ status: 'dropped' }),
    task({ templateId: 'tpl' }),
    task({ recurrence: { freq: 'daily' } }),
    task({ deletedAt: '2026-12-09T10:00:00Z' }),
  ];
  expect(projectProgress(tasks)).toEqual({ done: 2, open: 1, percent: 67 });
  expect(projectProgress([])).toEqual({ done: 0, open: 0, percent: null });
});

test('the next tasks are the open undated ones, in the project order', () => {
  const tasks = [
    task({ title: 'C', projectPosition: 3 }),
    task({ title: 'A', projectPosition: 1 }),
    task({ title: 'daté', projectPosition: 0, date: '2026-12-10' }),
    task({ title: 'fait', projectPosition: 0, status: 'done' }),
    task({ title: 'B', projectPosition: 2 }),
    task({ title: 'repeat', projectPosition: 0, templateId: 'tpl' }),
  ];
  expect(nextTasks(tasks).map((t) => t.title)).toEqual(['A', 'B', 'C']);
  expect(nextTasks(tasks, 2).map((t) => t.title)).toEqual(['A', 'B']);
});

test("a session's focus is shared equally between its tasks' projects", () => {
  const p = task({ projectId: 'P' });
  const q = task({ projectId: 'Q' });
  const none = task({ projectId: null });
  const occurrence = task({ projectId: 'P', templateId: 'tpl' });
  const tasks = [p, q, none, occurrence];
  expect(projectFocusMinutes('P', tasks, [session([p.id, q.id])], NOW)).toBe(25);
  expect(projectFocusMinutes('P', tasks, [session([none.id])], NOW)).toBe(0);
  expect(projectFocusMinutes('P', tasks, [session([occurrence.id])], NOW)).toBe(50);
  expect(projectFocusMinutes('P', tasks, [session([])], NOW)).toBe(0);
  expect(
    projectFocusMinutes('P', tasks, [session([p.id], { deletedAt: '2026-12-09T10:00:00Z' })], NOW),
  ).toBe(0);
});

test('a running session counts its minutes so far', () => {
  const p = task({ projectId: 'P' });
  const running = session([p.id], {
    status: 'running',
    startedAt: '2026-12-09T11:40:00.000Z',
    endsAt: '2026-12-09T12:30:00.000Z',
    focusS: 0,
  });
  expect(projectFocusMinutes('P', [p], [running], NOW)).toBe(20);
});
