import 'fake-indexeddb/auto';
import { db } from './db';
import {
  createTask,
  deleteTask,
  dropTask,
  listDayTasks,
  listDoneOn,
  listInboxTasks,
  listLaterTasks,
  toggleTask,
} from './tasks';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

test('createTask stores the task and one outbox entry', async () => {
  const t = await createTask({ title: 'Appeler la banque', date: '2026-12-03' });
  expect(await db.tasks.get(t.id)).toMatchObject({
    title: 'Appeler la banque',
    status: 'open',
    isPriority: false,
  });
  const outbox = await db.outbox.toArray();
  expect(outbox).toHaveLength(1);
  expect(outbox[0]).toMatchObject({ table: 'tasks', rowId: t.id });
});

test('toggleTask sets done with doneAt, then back to open', async () => {
  const t = await createTask({ title: 'A', date: '2026-12-03' });
  await toggleTask(t.id);
  const done = await db.tasks.get(t.id);
  expect(done?.status).toBe('done');
  expect(done?.doneAt).toEqual(expect.any(String));
  expect(done!.clientUpdatedAt >= t.clientUpdatedAt).toBe(true);
  await toggleTask(t.id);
  const open = await db.tasks.get(t.id);
  expect(open?.status).toBe('open');
  expect(open?.doneAt).toBeNull();
  expect(await db.outbox.count()).toBe(3);
});

test('lists exclude deleted tasks', async () => {
  const keep = await createTask({ title: 'Keep', date: '2026-12-03' });
  const gone = await createTask({ title: 'Gone', date: '2026-12-03' });
  await deleteTask(gone.id);
  expect((await db.tasks.get(gone.id))?.deletedAt).toEqual(expect.any(String));
  expect((await listDayTasks('2026-12-03')).map((t) => t.id)).toEqual([keep.id]);
});

test('listDayTasks returns only that date, ordered by position', async () => {
  const a = await createTask({ title: 'A', date: '2026-12-03' });
  await createTask({ title: 'Other day', date: '2026-12-04' });
  const b = await createTask({ title: 'B', date: '2026-12-03' });
  expect((await listDayTasks('2026-12-03')).map((t) => t.id)).toEqual([a.id, b.id]);
});

test('inbox lists tasks with no date', async () => {
  const someday = await createTask({ title: 'Un jour', date: null });
  await createTask({ title: 'Today', date: '2026-12-03' });
  expect((await listInboxTasks()).map((t) => t.id)).toEqual([someday.id]);
});

test('later tasks are those planned after today, by day, never dropped or deleted', async () => {
  const later = await createTask({ title: 'Jeudi', date: '2026-12-10' });
  await createTask({ title: 'Demain', date: '2026-12-08' });
  await createTask({ title: 'Ce jour', date: '2026-12-07' });
  await createTask({ title: 'Sans date', date: null });
  const dropped = await createTask({ title: 'Abandonnée', date: '2026-12-09' });
  await dropTask(dropped.id);
  const gone = await createTask({ title: 'Supprimée', date: '2026-12-09' });
  await deleteTask(gone.id);
  const done = await createTask({ title: 'Déjà faite', date: '2026-12-09' });
  await toggleTask(done.id);
  expect((await listLaterTasks('2026-12-07')).map((t) => t.title)).toEqual([
    'Demain',
    'Déjà faite',
    'Jeudi',
  ]);
  expect(later.date).toBe('2026-12-10');
});

test('the tasks done on a day, in their order', async () => {
  const a = await createTask({ title: 'A', date: '2026-12-07' });
  const b = await createTask({ title: 'B', date: '2026-12-07' });
  await createTask({ title: 'Ouverte', date: '2026-12-07' });
  const other = await createTask({ title: 'Autre jour', date: '2026-12-06' });
  for (const t of [b, a, other]) await toggleTask(t.id);
  expect((await listDoneOn('2026-12-07')).map((t) => t.title)).toEqual(['A', 'B']);
});

describe('« Ce soir » is a mark, not 19:00', () => {
  test('the « Ce soir » chip plans an evening task with no hour', async () => {
    const { planFor } = await import('../app/when');
    const plan = planFor('tonight', '2026-12-10');
    const t = await createTask({ title: 'Linge', ...plan });
    expect(t).toMatchObject({ date: '2026-12-10', time: null, evening: true });
  });

  test('giving an hour or another day takes the evening mark away', async () => {
    const { moveTask, updateTask } = await import('./tasks');
    const a = await createTask({ title: 'Linge', date: '2026-12-10', evening: true });
    await updateTask(a.id, { time: '20:30' });
    expect(await db.tasks.get(a.id)).toMatchObject({ time: '20:30', evening: false });
    const b = await createTask({ title: 'Lire', date: '2026-12-10', evening: true });
    await updateTask(b.id, { date: '2026-12-11' });
    expect((await db.tasks.get(b.id))!.evening).toBe(false);
    const c = await createTask({ title: 'Appeler', date: '2026-12-10', evening: true });
    await moveTask(c.id, '2026-12-11');
    expect((await db.tasks.get(c.id))!.evening).toBe(false);
  });

  test('a new day keeps the evening mark when the patch asks for it', async () => {
    const { updateTask } = await import('./tasks');
    const a = await createTask({ title: 'Linge', date: '2026-12-10' });
    await updateTask(a.id, { date: '2026-12-11', evening: true });
    expect(await db.tasks.get(a.id)).toMatchObject({ date: '2026-12-11', evening: true });
  });
});
