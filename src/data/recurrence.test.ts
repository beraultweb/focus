import 'fake-indexeddb/auto';
import { applyRemote } from '../sync/apply';
import { toRow } from '../sync/tables';
import { db } from './db';
import { ensureOccurrences, occurrenceId, occursOn } from './recurrence';
import {
  createTask,
  deleteTask,
  listInboxTasks,
  listTemplates,
  toggleTask,
  updateTask,
} from './tasks';
import type { Recurrence, Task } from './types';

const USER = '00000000-0000-4000-8000-00000000000a';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

async function template(title: string, recurrence: Recurrence): Promise<Task> {
  const t = await createTask({ title, date: null });
  await updateTask(t.id, { recurrence, time: '08:00', estimateMin: 15 });
  return (await db.tasks.get(t.id))!;
}

test('daily, every-2-days and weekly-on-weekdays rules', () => {
  // Anchor: Wednesday 2 December 2026.
  const anchor = '2026-12-02';
  const daily: Recurrence = { freq: 'daily' };
  const every2: Recurrence = { freq: 'daily', interval: 2 };
  const weekdays: Recurrence = { freq: 'weekly', days: [1, 2, 3, 4, 5] };
  const sameDay: Recurrence = { freq: 'weekly' };
  const fortnight: Recurrence = { freq: 'weekly', days: [1], interval: 2 };
  const cases: Array<[Recurrence, string, boolean]> = [
    [daily, '2026-12-01', false], // before the anchor
    [daily, '2026-12-02', true],
    [daily, '2027-03-29', true], // across daylight saving
    [every2, '2026-12-03', false],
    [every2, '2026-12-04', true],
    [weekdays, '2026-12-05', false], // Saturday
    [weekdays, '2026-12-07', true], // Monday
    [sameDay, '2026-12-09', true], // next Wednesday
    [sameDay, '2026-12-10', false],
    [fortnight, '2026-12-07', false], // Monday of the next week
    [fortnight, '2026-12-14', true], // two weeks after the anchor's week
  ];
  for (const [rec, date, expected] of cases)
    expect([rec, date, occursOn(rec, date, anchor)]).toEqual([rec, date, expected]);
});

test("ensureOccurrences creates each day's occurrence once", async () => {
  const tpl = await template('Méditer', { freq: 'daily' });
  const day = '2026-12-20';
  expect(await ensureOccurrences(day)).toBe(1);
  expect(await ensureOccurrences(day)).toBe(0);
  const occ = await db.tasks.get(occurrenceId(tpl.id, day));
  expect(occ).toMatchObject({
    title: 'Méditer',
    date: day,
    time: '08:00',
    estimateMin: 15,
    templateId: tpl.id,
    recurrence: null,
    isPriority: false,
    status: 'open',
    clientUpdatedAt: '1970-01-01T00:00:00.000Z',
  });
  // Same id on every device.
  expect(occurrenceId(tpl.id, day)).toBe(occurrenceId(tpl.id, day));
  expect(occurrenceId(tpl.id, day)).not.toBe(occurrenceId(tpl.id, '2026-12-21'));
});

test('a generated occurrence never overwrites an edited one', async () => {
  const tpl = await template('Sport', { freq: 'daily' });
  const day = '2026-12-20';
  await ensureOccurrences(day);
  const id = occurrenceId(tpl.id, day);
  await toggleTask(id); // checked here
  await db.outbox.clear(); // already sent
  // The same occurrence, freshly generated on another device, arrives.
  const generated = {
    ...(await db.tasks.get(id))!,
    status: 'open' as const,
    doneAt: null,
    clientUpdatedAt: '1970-01-01T00:00:00.000Z',
  };
  await applyRemote('tasks', [
    { ...toRow(generated, USER), updated_at: '2026-12-20T09:00:00.000Z' },
  ]);
  expect((await db.tasks.get(id))?.status).toBe('done');
});

test('an occurrence checked on another device replaces the one generated here', async () => {
  const tpl = await template('Sport', { freq: 'daily' });
  const day = '2026-12-20';
  await ensureOccurrences(day); // generated here, not sent yet
  const id = occurrenceId(tpl.id, day);
  const checked = {
    ...(await db.tasks.get(id))!,
    status: 'done' as const,
    doneAt: '2026-12-20T08:30:00.000Z',
    clientUpdatedAt: '2026-12-20T08:30:00.000Z',
  };
  await applyRemote('tasks', [{ ...toRow(checked, USER), updated_at: '2026-12-20T08:30:01.000Z' }]);
  expect((await db.tasks.get(id))?.status).toBe('done');
});

test('a deleted template stops producing occurrences', async () => {
  const tpl = await template('Arroser', { freq: 'daily' });
  await deleteTask(tpl.id);
  expect(await ensureOccurrences('2026-12-20')).toBe(0);
});

test('templates are not listed in the inbox', async () => {
  const tpl = await template('Lessive', { freq: 'weekly', days: [6] });
  const inbox = await createTask({ title: 'Idée', date: null });
  expect((await listInboxTasks()).map((t) => t.id)).toEqual([inbox.id]);
  expect((await listTemplates()).map((t) => t.id)).toEqual([tpl.id]);
});

test("an occurrence belongs to its template's project", async () => {
  const tpl = await template('Veille', { freq: 'daily' });
  await db.tasks.update(tpl.id, { projectId: 'p1', projectPosition: 1 });
  await ensureOccurrences('2026-12-20');
  expect(await db.tasks.get(occurrenceId(tpl.id, '2026-12-20'))).toMatchObject({
    projectId: 'p1',
  });
});
