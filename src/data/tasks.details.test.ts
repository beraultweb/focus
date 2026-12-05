import 'fake-indexeddb/auto';
import { db } from './db';
import {
  createTask,
  dropTask,
  listOverdueTasks,
  listUpcomingTasks,
  moveTask,
  setPriority,
  toggleTask,
  updateTask,
} from './tasks';
import { addDays, localDate } from '../lib/dates';

const DAY = '2026-12-05';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

test('setPriority refuses a fourth priority', async () => {
  const ids = [];
  for (const n of [1, 2, 3, 4, 5]) ids.push((await createTask({ title: `t${n}`, date: DAY })).id);
  expect(await setPriority(ids[0], true)).toBe('ok');
  expect(await setPriority(ids[1], true)).toBe('ok');
  expect(await setPriority(ids[2], true)).toBe('ok');
  expect(await setPriority(ids[3], true)).toBe('limit');
  expect((await db.tasks.get(ids[3]))?.isPriority).toBe(false);
  // A done priority still counts.
  await toggleTask(ids[0]);
  expect(await setPriority(ids[3], true)).toBe('limit');
  // A dropped one frees its slot.
  await dropTask(ids[1]);
  expect(await setPriority(ids[3], true)).toBe('ok');
  // Re-asking for a star it already has is fine, and removing one always works.
  expect(await setPriority(ids[3], true)).toBe('ok');
  expect(await setPriority(ids[3], false)).toBe('ok');
});

test('quick add with a star on a full day adds the task without the star', async () => {
  for (const n of [1, 2, 3]) await createTask({ title: `p${n}`, date: DAY, isPriority: true });
  const fourth = await createTask({ title: 'p4', date: DAY, isPriority: true });
  expect(fourth.isPriority).toBe(false);
  const other = await createTask({ title: 'other day', date: '2026-12-06', isPriority: true });
  expect(other.isPriority).toBe(true);
});

test('a deadline on an inbox task plans it for that day', async () => {
  const t = await createTask({ title: 'Dossier', date: null });
  await updateTask(t.id, { deadlineAt: '2026-12-09T13:00:00.000Z' });
  expect((await db.tasks.get(t.id))?.date).toBe('2026-12-09');
  // A planned task keeps its day.
  const u = await createTask({ title: 'Planned', date: DAY });
  await updateTask(u.id, { deadlineAt: '2026-12-09T13:00:00.000Z', needsPrep: true });
  expect(await db.tasks.get(u.id)).toMatchObject({ date: DAY, needsPrep: true });
  // Removing the deadline removes "à préparer la veille".
  await updateTask(u.id, { deadlineAt: null });
  expect((await db.tasks.get(u.id))?.needsPrep).toBe(false);
});

test('overdue lists open tasks before today only', async () => {
  const old = await createTask({ title: 'old', date: '2026-12-03' });
  const yesterday = await createTask({ title: 'yesterday', date: '2026-12-04' });
  const done = await createTask({ title: 'done', date: '2026-12-04' });
  await toggleTask(done.id);
  const dropped = await createTask({ title: 'dropped', date: '2026-12-04' });
  await dropTask(dropped.id);
  await createTask({ title: 'today', date: DAY });
  await createTask({ title: 'inbox', date: null });
  expect((await listOverdueTasks(DAY)).map((t) => t.id)).toEqual([old.id, yesterday.id]);
  await moveTask(old.id, DAY);
  expect((await listOverdueTasks(DAY)).map((t) => t.id)).toEqual([yesterday.id]);
});

test('upcoming lists deadlines in the next 7 days not planned today', async () => {
  const soon = await createTask({ title: 'soon', date: '2026-12-08' });
  await updateTask(soon.id, { deadlineAt: '2026-12-08T13:00:00.000Z' });
  const later = await createTask({ title: 'later', date: '2026-12-20' });
  await updateTask(later.id, { deadlineAt: '2026-12-20T13:00:00.000Z' });
  const today = await createTask({ title: 'today', date: DAY });
  await updateTask(today.id, { deadlineAt: '2026-12-07T13:00:00.000Z' });
  const first = await createTask({ title: 'first', date: '2026-12-06' });
  await updateTask(first.id, { deadlineAt: '2026-12-06T09:00:00.000Z' });
  expect((await listUpcomingTasks(DAY)).map((t) => t.title)).toEqual(['first', 'soon']);
});

test('moving a priority to a day that already has three drops its star', async () => {
  const day = localDate();
  const other = addDays(day, 1);
  for (const title of ['A', 'B', 'C']) await createTask({ title, date: other, isPriority: true });
  const p = await createTask({ title: 'P', date: day, isPriority: true });
  await moveTask(p.id, other);
  expect(await db.tasks.get(p.id)).toMatchObject({ date: other, isPriority: false });
  const q = await createTask({ title: 'Q', date: day, isPriority: true });
  await updateTask(q.id, { date: null });
  expect(await db.tasks.get(q.id)).toMatchObject({ date: null, isPriority: false });
  const r = await createTask({ title: 'R', date: day, isPriority: true });
  await updateTask(r.id, { date: addDays(day, 2) });
  expect(await db.tasks.get(r.id)).toMatchObject({ isPriority: true });
});

test('repeating tasks missed on past days are not listed as overdue', async () => {
  const day = localDate();
  const yesterday = addDays(day, -1);
  const tpl = await createTask({ title: 'Méditer', date: day });
  await updateTask(tpl.id, { recurrence: { freq: 'daily' }, date: null });
  // The template was created today; make it older so yesterday had an occurrence.
  await db.tasks.update(tpl.id, { createdAt: new Date(Date.now() - 3 * 86_400_000).toISOString() });
  const { ensureOccurrences } = await import('./recurrence');
  await ensureOccurrences(yesterday);
  expect(await db.tasks.filter((t) => t.templateId === tpl.id).count()).toBe(1);
  await createTask({ title: 'Devis', date: yesterday });
  expect((await listOverdueTasks(day)).map((t) => t.title)).toEqual(['Devis']);
});
