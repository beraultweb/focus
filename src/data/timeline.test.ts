import 'fake-indexeddb/auto';
import { db } from './db';
import { createTask, dropTask, toggleTask, updateTask } from './tasks';
import { extendTask, laterToday, listTimelineDay, placeTask, tomorrowTask } from './timeline';

const D = '2026-12-10';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const placed = async (title: string, time: string, estimateMin: number | null = null) => {
  const t = await createTask({ title, date: D, time });
  if (estimateMin) await updateTask(t.id, { estimateMin });
  return t;
};

test('placing an evening task gives it an hour and takes the evening mark away', async () => {
  const t = await createTask({ title: 'Linge', date: D, evening: true });
  await placeTask(t.id, '20:30', 45);
  expect(await db.tasks.get(t.id)).toMatchObject({
    time: '20:30',
    estimateMin: 45,
    evening: false,
  });
});

test('« Encore 15 min » lengthens the task and pushes only what it would overlap', async () => {
  const a = await placed('A', '09:00', 60);
  const b = await placed('B', '10:00');
  const c = await placed('C', '10:30');
  const d = await placed('D', '13:00');
  await extendTask(a.id);
  expect((await db.tasks.get(a.id))!.estimateMin).toBe(75);
  expect((await db.tasks.get(b.id))!.time).toBe('10:15');
  expect((await db.tasks.get(c.id))!.time).toBe('10:45');
  expect((await db.tasks.get(d.id))!.time).toBe('13:00');
});

test('« Encore 15 min » leaves done tasks where they are', async () => {
  const a = await placed('A', '09:00', 60);
  const b = await placed('B', '10:00');
  await toggleTask(b.id);
  await extendTask(a.id);
  expect((await db.tasks.get(b.id))!.time).toBe('10:00');
});

test('« Plus tard aujourd’hui » takes the hour away', async () => {
  const a = await placed('A', '09:00');
  await laterToday(a.id);
  expect(await db.tasks.get(a.id)).toMatchObject({ date: D, time: null });
});

test('« Demain » sends the task to tomorrow with no hour, counted as postponed', async () => {
  const a = await placed('A', '09:00');
  await tomorrowTask(a.id);
  expect(await db.tasks.get(a.id)).toMatchObject({
    date: '2026-12-11',
    time: null,
    postponedCount: 1,
  });
});

test('a day splits into placed tasks, tasks to place and tonight’s tasks', async () => {
  await placed('Rapport', '09:00');
  const done = await placed('Sport', '08:00');
  await toggleTask(done.id);
  const free = await createTask({ title: 'Courses', date: D });
  const eve = await createTask({ title: 'Linge', date: D, evening: true });
  const gone = await placed('Abandonnée', '11:00');
  await dropTask(gone.id);
  const day = await listTimelineDay(D);
  expect(day.placed.map((t) => t.title)).toEqual(['Sport', 'Rapport']);
  expect(day.unplaced.map((t) => t.id)).toEqual([free.id]);
  expect(day.evening.map((t) => t.id)).toEqual([eve.id]);
});
