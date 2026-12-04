import 'fake-indexeddb/auto';
import { db } from '../data/db';
import { createTask, toggleTask } from '../data/tasks';
import type { Task } from '../data/types';
import { isPermanentCode, PermanentSyncError, type SyncBackend } from './backend';
import { fromRow, toRow, type TaskRow } from './mapping';
import { applyRemote } from './apply';
import { pullChanges } from './pull';
import { pushOutbox, rejectedCount } from './push';
import { startSync } from './engine';

const USER = '00000000-0000-4000-8000-00000000000a';

/** In-memory stand-in for Supabase: stores rows and stamps updated_at like the server trigger. */
function fakeBackend() {
  const rows = new Map<string, TaskRow>();
  let clock = Date.parse('2026-12-03T12:00:00Z');
  const stamp = () => new Date(clock++).toISOString();
  const backend: SyncBackend & { rows: Map<string, TaskRow>; failNext: number } = {
    rows,
    failNext: 0,
    upsertTasks: vi.fn(async (batch: TaskRow[]) => {
      if (backend.failNext > 0) {
        backend.failNext--;
        throw new Error('network down');
      }
      for (const r of batch) rows.set(r.id, { ...r, updated_at: stamp() });
    }),
    fetchTasksSince: vi.fn(async (since: string | null) =>
      [...rows.values()]
        .filter((r) => since === null || r.updated_at! >= since)
        .sort((a, b) => a.updated_at!.localeCompare(b.updated_at!)),
    ),
    subscribeTasks: vi.fn(() => () => {}),
  };
  return { backend, stamp };
}

function remoteRow(over: Partial<TaskRow>): TaskRow {
  return {
    id: crypto.randomUUID(),
    user_id: USER,
    title: 'Remote',
    note: null,
    date: '2026-12-03',
    time: null,
    deadline_at: null,
    needs_prep: false,
    is_priority: false,
    estimate_min: null,
    status: 'open',
    done_at: null,
    position: 1,
    recurrence: null,
    template_id: null,
    created_at: '2026-12-03T09:00:00.000Z',
    updated_at: '2026-12-03T12:00:00.000Z',
    client_updated_at: '2026-12-03T09:00:00.000Z',
    deleted_at: null,
    ...over,
  };
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

test('toRow/fromRow round-trip', async () => {
  const t = await createTask({ title: 'Round trip', date: '2026-12-03', isPriority: true });
  const row = toRow(t, USER);
  expect(row).toMatchObject({
    id: t.id,
    user_id: USER,
    is_priority: true,
    client_updated_at: t.clientUpdatedAt,
  });
  expect(fromRow(row)).toEqual({ ...t, userId: USER });
});

test('pushOutbox sends rows and clears outbox', async () => {
  const { backend } = fakeBackend();
  const a = await createTask({ title: 'A', date: '2026-12-03' });
  await toggleTask(a.id);
  await createTask({ title: 'B', date: null });
  const res = await pushOutbox(backend, USER);
  expect(res.pushed).toBe(2); // A once (deduplicated), B once
  expect(backend.rows.get(a.id)?.status).toBe('done');
  expect(await db.outbox.count()).toBe(0);
});

test('push retries pending outbox after a failure', async () => {
  const { backend } = fakeBackend();
  const a = await createTask({ title: 'Offline check', date: '2026-12-03' });
  backend.failNext = 1;
  await expect(pushOutbox(backend, USER)).rejects.toThrow('network down');
  expect(await db.outbox.count()).toBe(1);
  await pushOutbox(backend, USER);
  expect(await db.outbox.count()).toBe(0);
  expect(backend.rows.has(a.id)).toBe(true);
});

test('pullChanges applies newer remote rows and advances lastPulledAt', async () => {
  const { backend } = fakeBackend();
  const r = remoteRow({ title: 'From iPhone', updated_at: '2026-12-03T12:00:05.000Z' });
  backend.rows.set(r.id, r);
  const res = await pullChanges(backend);
  expect(res.applied).toBe(1);
  expect((await db.tasks.get(r.id))?.title).toBe('From iPhone');
  expect((await db.meta.get('lastPulledAt'))?.value).toBe('2026-12-03T12:00:05.000Z');
  await pullChanges(backend);
  expect(backend.fetchTasksSince).toHaveBeenLastCalledWith('2026-12-03T12:00:05.000Z');
});

test('applyRemote ignores older or pending rows', async () => {
  const local = await createTask({ title: 'Local edit', date: '2026-12-03' });
  // Pending: the local change has not been pushed yet.
  const pending = remoteRow({
    id: local.id,
    title: 'Remote newer',
    client_updated_at: '2099-01-01T00:00:00.000Z',
  });
  expect(await applyRemote([pending])).toBe(0);
  expect((await db.tasks.get(local.id))?.title).toBe('Local edit');

  // Older: no pending entry, but the local copy is newer.
  await db.outbox.clear();
  const older = remoteRow({
    id: local.id,
    title: 'Remote older',
    client_updated_at: '2000-01-01T00:00:00.000Z',
  });
  expect(await applyRemote([older])).toBe(0);
  expect((await db.tasks.get(local.id))?.title).toBe('Local edit');

  // Newer and not pending: applied.
  const newer = remoteRow({
    id: local.id,
    title: 'Remote wins',
    client_updated_at: '2099-01-01T00:00:00.000Z',
  });
  expect(await applyRemote([newer])).toBe(1);
  expect((await db.tasks.get(local.id))?.title).toBe('Remote wins');
});

test('startSync without session keeps outbox', async () => {
  const { backend } = fakeBackend();
  await createTask({ title: 'Signed out', date: '2026-12-03' });
  const stop = startSync(backend, () => null);
  await new Promise((r) => setTimeout(r, 30));
  stop();
  expect(backend.upsertTasks).not.toHaveBeenCalled();
  expect(await db.outbox.count()).toBe(1);
});

test('startSync pushes a local write soon after it happens', async () => {
  const { backend } = fakeBackend();
  const stop = startSync(backend, () => USER, { debounceMs: 10 });
  const t: Task = await createTask({ title: 'Live', date: '2026-12-03' });
  await vi.waitFor(() => expect(backend.rows.has(t.id)).toBe(true), { timeout: 1000 });
  expect(backend.subscribeTasks).toHaveBeenCalledWith(USER, expect.any(Function));
  stop();
});

test('a row the server rejects is set aside and does not block the others', async () => {
  const { backend } = fakeBackend();
  const upsert = backend.upsertTasks;
  backend.upsertTasks = vi.fn(async (batch: TaskRow[]) => {
    if (batch.some((r) => r.title === 'bad'))
      throw new PermanentSyncError('new row violates check constraint');
    return upsert(batch);
  });
  const good = await createTask({ title: 'good', date: '2026-12-03' });
  await createTask({ title: 'bad', date: '2026-12-03' });
  await pushOutbox(backend, USER);
  expect(backend.rows.has(good.id)).toBe(true);
  expect(await db.outbox.count()).toBe(0);
  expect(await rejectedCount()).toBe(1);
});

test('a network error keeps every row queued', async () => {
  const { backend } = fakeBackend();
  backend.upsertTasks = vi.fn(async () => {
    throw new Error('Failed to fetch');
  });
  await createTask({ title: 'A', date: '2026-12-03' });
  await expect(pushOutbox(backend, USER)).rejects.toThrow();
  expect(await db.outbox.count()).toBe(1);
  expect(await rejectedCount()).toBe(0);
});

test('Postgres data, constraint and permission errors are permanent', () => {
  expect(isPermanentCode('23514')).toBe(true); // check_violation
  expect(isPermanentCode('22001')).toBe(true); // string too long
  expect(isPermanentCode('42501')).toBe(true); // RLS
  expect(isPermanentCode('PGRST301')).toBe(false); // JWT expired: retry after refresh
  expect(isPermanentCode(undefined)).toBe(false);
});
