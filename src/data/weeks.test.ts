import 'fake-indexeddb/auto';
import { db } from './db';
import { createTask, moveTask, toggleTask, updateTask } from './tasks';
import { closeWeek, listWeekDays, listWeekTasks, setWeekOf } from './weeks';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

test('a week task stays listed until done, even weeks later', async () => {
  const old = await createTask({ title: 'Ancienne', date: null });
  await setWeekOf(old.id, '2026-11-30');
  const next = await createTask({ title: 'Lundi', date: null });
  await setWeekOf(next.id, '2026-12-14');
  const dated = await createTask({ title: 'Datée', date: '2026-12-10' });
  await setWeekOf(dated.id, '2026-12-07');
  const done = await createTask({ title: 'Faite', date: null });
  await setWeekOf(done.id, '2026-12-07');
  await toggleTask(done.id);
  expect((await listWeekTasks('2026-12-13')).map((t) => t.title)).toEqual(['Ancienne']);
  expect((await listWeekTasks('2026-12-14')).map((t) => t.title)).toEqual(['Ancienne', 'Lundi']);
});

test('closing a week carries its unfinished tasks and records the review once', async () => {
  const t = await createTask({ title: 'Site', date: null });
  await setWeekOf(t.id, '2026-12-07');
  await closeWeek('2026-12-07', '2026-12-14');
  await closeWeek('2026-12-07', '2026-12-14');
  expect((await db.tasks.get(t.id))!.weekOf).toBe('2026-12-14');
  const reviews = await db.weekReviews.toArray();
  expect(reviews).toHaveLength(1);
  expect(reviews[0].weekOf).toBe('2026-12-07');
});

test('a day without a review still has its percentage in the week', async () => {
  const a = await createTask({ title: 'A', date: '2026-12-08' });
  await createTask({ title: 'B', date: '2026-12-08' });
  await toggleTask(a.id);
  const days = await listWeekDays('2026-12-07', new Date(2026, 11, 13, 21));
  expect(days).toHaveLength(7);
  expect(days[1]).toMatchObject({ date: '2026-12-08', validated: false });
  expect(days[1].summary.percent).toBe(50);
  expect(days[0].summary.percent).toBeNull();
});

test('a week task given a day, then sent to À trier, does not come back into the week', async () => {
  const t = await createTask({ title: 'Site', date: null });
  await setWeekOf(t.id, '2026-12-07');
  await moveTask(t.id, '2026-12-14');
  await moveTask(t.id, null);
  expect(await listWeekTasks('2026-12-21')).toEqual([]);
  expect((await db.tasks.get(t.id))!.weekOf).toBeNull();
});

test('a week task made repeating leaves the week', async () => {
  const t = await createTask({ title: 'Sport', date: null });
  await setWeekOf(t.id, '2026-12-07');
  await updateTask(t.id, { recurrence: { freq: 'daily' } });
  expect(await listWeekTasks('2026-12-13')).toEqual([]);
  expect((await db.tasks.get(t.id))!.weekOf).toBeNull();
});
