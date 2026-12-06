import 'fake-indexeddb/auto';
import { db } from './db';
import {
  currentFocus,
  finishFocus,
  focusMinutesOn,
  pauseFocus,
  resumeFocus,
  settleFocus,
  startFocus,
  stopFocus,
} from './focus';
import { createTask } from './tasks';
import type { FocusSession } from './types';

// Local times: the day of a session is the device's day.
const at = (hhmm: string) => new Date(`2026-12-07T${hhmm}:00`);
const get = async (id: string) => (await db.focusSessions.get(id))!;

beforeEach(async () => {
  await db.delete();
  await db.open();
});

async function start(hhmm = '10:00', taskIds = ['t1']) {
  return startFocus({ taskIds, plannedMin: 25, breakMin: 5 }, at(hhmm));
}

test('starting a session stops the one in progress', async () => {
  const first = await start('10:00');
  expect(first).toMatchObject({ status: 'running', endsAt: at('10:25').toISOString() });
  const second = await start('10:10');
  expect(await get(first.id)).toMatchObject({ status: 'stopped', focusS: 600, pausedAt: null });
  expect((await get(second.id)).status).toBe('running');
  expect(await db.outbox.filter((e) => e.table === 'focus_sessions').count()).toBe(3);
});

test('a pause then resume pushes the end by the pause length', async () => {
  const s = await start();
  await pauseFocus(s.id, at('10:10'));
  expect(await get(s.id)).toMatchObject({ status: 'paused', pausedAt: at('10:10').toISOString() });
  await resumeFocus(s.id, at('10:13'));
  expect(await get(s.id)).toMatchObject({
    status: 'running',
    pausedAt: null,
    endsAt: at('10:28').toISOString(),
  });
});

test('a session is only paused during its focus time', async () => {
  const s = await start();
  await pauseFocus(s.id, at('10:27'));
  expect((await get(s.id)).status).toBe('running');
});

test('a resume after 8 minutes only pushes the end by 5', async () => {
  const s = await start();
  await pauseFocus(s.id, at('10:10'));
  await resumeFocus(s.id, at('10:18'));
  expect((await get(s.id)).endsAt).toBe(at('10:30').toISOString());
});

test('settleFocus writes the automatic resume once', async () => {
  const s = await start();
  await pauseFocus(s.id, at('10:10'));
  await settleFocus(s.id, at('10:12'));
  expect((await get(s.id)).status).toBe('paused');
  await settleFocus(s.id, at('10:16'));
  const settled = await get(s.id);
  expect(settled).toMatchObject({
    status: 'running',
    pausedAt: null,
    endsAt: at('10:30').toISOString(),
  });
  const outbox = await db.outbox.count();
  await settleFocus(s.id, at('10:17'));
  expect((await get(s.id)).clientUpdatedAt).toBe(settled.clientUpdatedAt);
  expect(await db.outbox.count()).toBe(outbox);
});

test('stopping keeps the time done', async () => {
  const s = await start();
  await pauseFocus(s.id, at('10:10'));
  await stopFocus(s.id, at('10:12'));
  expect(await get(s.id)).toMatchObject({ status: 'stopped', focusS: 600, pausedAt: null });
});

test('finishing marks the ticked tasks done and keeps the note', async () => {
  const a = await createTask({ title: 'Lire', date: '2026-12-07' });
  const b = await createTask({ title: 'Écrire', date: '2026-12-07' });
  const s = await start('10:00', [a.id, b.id]);
  await finishFocus(s.id, { doneTaskIds: [a.id], note: 'Chapitre 2 lu' });
  expect(await get(s.id)).toMatchObject({
    status: 'done',
    focusS: 1500,
    outcomeNote: 'Chapitre 2 lu',
  });
  expect((await db.tasks.get(a.id))!.status).toBe('done');
  expect((await db.tasks.get(b.id))!.status).toBe('open');
  // Already done stays done (no toggle back).
  await finishFocus(s.id, { doneTaskIds: [a.id], note: null });
  expect((await db.tasks.get(a.id))!.status).toBe('done');
});

function row(over: Partial<FocusSession>): FocusSession {
  return {
    id: 'f',
    userId: null,
    taskIds: ['t1'],
    plannedMin: 25,
    breakMin: 5,
    startedAt: at('10:00').toISOString(),
    endsAt: at('10:25').toISOString(),
    pausedAt: null,
    focusS: 0,
    status: 'running',
    outcomeNote: null,
    createdAt: at('10:00').toISOString(),
    updatedAt: null,
    clientUpdatedAt: at('10:00').toISOString(),
    deletedAt: null,
    ...over,
  };
}

test('the current session is the latest one started', () => {
  // Two devices each started one before syncing.
  const older = row({ id: 'a' });
  const newer = row({
    id: 'b',
    startedAt: at('10:05').toISOString(),
    endsAt: at('10:30').toISOString(),
  });
  expect(currentFocus([newer, older], at('10:10'))?.id).toBe('b');
  expect(currentFocus([row({ id: 'c', deletedAt: at('10:01').toISOString() })], at('10:02'))).toBe(
    null,
  );
  expect(currentFocus([row({ status: 'stopped' })], at('10:02'))).toBeNull();
});

test('an ended session that still needs its outcome is current', () => {
  expect(currentFocus([row({})], at('11:00'))?.id).toBe('f');
  expect(currentFocus([row({ status: 'done' })], at('11:00'))).toBeNull();
  // A done session is still current during its break.
  expect(currentFocus([row({ status: 'done' })], at('10:27'))?.id).toBe('f');
});

test('focus minutes of the day add up, pauses excluded', () => {
  const sessions = [
    row({ id: 'a', status: 'done', focusS: 1500 }),
    row({ id: 'b', status: 'stopped', focusS: 659 }),
    // Running since 11:00, paused 11:10–11:13: at 11:20, 17 minutes done.
    row({
      id: 'c',
      startedAt: at('11:00').toISOString(),
      endsAt: at('11:28').toISOString(),
    }),
    row({ id: 'd', startedAt: '2026-12-06T10:00:00', status: 'done', focusS: 1500 }),
    row({ id: 'e', status: 'done', focusS: 1500, deletedAt: at('12:00').toISOString() }),
  ];
  expect(focusMinutesOn('2026-12-07', sessions, at('11:20'))).toBe(25 + 10 + 17);
});
