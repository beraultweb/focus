import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { db } from '../data/db';
import { createTask, toggleTask } from '../data/tasks';
import type { HabitLog, SyncedTable, Task } from '../data/types';
import { saveRow } from '../data/write';
import {
  isPermanentCode,
  PAGE_SIZE,
  PermanentSyncError,
  type Row,
  type SyncBackend,
} from './backend';
import { fromRow, TABLE_ORDER, TABLES, toRow, type TaskRow } from './tables';
import type { DayReview, FocusSession, Project, Settings, WeekReview } from '../data/types';
import { DEFAULT_SETTINGS } from '../../supabase/functions/_shared/settings.ts';
import { applyRemote } from './apply';
import { pullChanges } from './pull';
import { pushOutbox, rejectedCount } from './push';
import { startSync } from './engine';
import { pendingRows } from './useSyncStatus';
import { addDays, localDate } from '../lib/dates';

const USER = '00000000-0000-4000-8000-00000000000a';

/** In-memory stand-in for Supabase: one map per table, stamps updated_at like the server trigger. */
function fakeBackend() {
  const tables: Record<SyncedTable, Map<string, Row>> = {
    tasks: new Map(),
    routines: new Map(),
    habits: new Map(),
    habit_logs: new Map(),
    settings: new Map(),
    focus_sessions: new Map(),
    day_reviews: new Map(),
    projects: new Map(),
    week_reviews: new Map(),
  };
  let clock = Date.parse('2026-12-03T12:00:00Z');
  const stamp = () => new Date(clock++).toISOString();
  const backend: SyncBackend & {
    tables: typeof tables;
    rows: Map<string, Row>;
    failNext: number;
  } = {
    tables,
    rows: tables.tasks,
    failNext: 0,
    upsert: vi.fn(async (table: SyncedTable, batch: Row[]) => {
      if (backend.failNext > 0) {
        backend.failNext--;
        throw new Error('network down');
      }
      for (const r of batch) tables[table].set(r.id, { ...r, updated_at: stamp() });
    }),
    // Like PostgREST: ordered by (updated_at, id), one page at a time; `afterId` continues a page.
    fetchSince: vi.fn(async (table: SyncedTable, since: string | null, afterId?: string) =>
      [...tables[table].values()]
        .filter(
          (r) =>
            since === null ||
            (afterId === undefined
              ? r.updated_at! >= since
              : r.updated_at! > since || (r.updated_at === since && r.id > afterId)),
        )
        .sort((a, b) => a.updated_at!.localeCompare(b.updated_at!) || a.id.localeCompare(b.id))
        .slice(0, PAGE_SIZE),
    ),
    subscribe: vi.fn(() => () => {}),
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
    postponed_count: 0,
    project_id: null,
    project_position: null,
    week_of: null,
    evening: false,
    planned_on: null,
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
  expect((await db.meta.get('lastPulledAt:tasks'))?.value).toBe('2026-12-03T12:00:05.000Z');
  await pullChanges(backend);
  // Re-reads 5 s before the cursor, so a row committed late is not skipped.
  expect(backend.fetchSince).toHaveBeenCalledWith('tasks', '2026-12-03T12:00:00.000Z');
});

test('applyRemote ignores older or pending rows', async () => {
  const local = await createTask({ title: 'Local edit', date: '2026-12-03' });
  // Pending: the local change has not been pushed yet and is as recent as the remote row.
  const pending = remoteRow({
    id: local.id,
    title: 'Remote same time',
    client_updated_at: local.clientUpdatedAt,
  });
  expect(await applyRemote('tasks', [pending])).toBe(0);
  expect((await db.tasks.get(local.id))?.title).toBe('Local edit');

  // Older: no pending entry, but the local copy is newer.
  await db.outbox.clear();
  const older = remoteRow({
    id: local.id,
    title: 'Remote older',
    client_updated_at: '2000-01-01T00:00:00.000Z',
  });
  expect(await applyRemote('tasks', [older])).toBe(0);
  expect((await db.tasks.get(local.id))?.title).toBe('Local edit');

  // Newer and not pending: applied.
  const newer = remoteRow({
    id: local.id,
    title: 'Remote wins',
    client_updated_at: '2099-01-01T00:00:00.000Z',
  });
  expect(await applyRemote('tasks', [newer])).toBe(1);
  expect((await db.tasks.get(local.id))?.title).toBe('Remote wins');
});

test('startSync without session keeps outbox', async () => {
  const { backend } = fakeBackend();
  await createTask({ title: 'Signed out', date: '2026-12-03' });
  const stop = startSync(backend, () => null);
  await new Promise((r) => setTimeout(r, 30));
  stop();
  expect(backend.upsert).not.toHaveBeenCalled();
  expect(await db.outbox.count()).toBe(1);
});

test('startSync pushes a local write soon after it happens', async () => {
  const { backend } = fakeBackend();
  const stop = startSync(backend, () => USER, { debounceMs: 10 });
  const t: Task = await createTask({ title: 'Live', date: '2026-12-03' });
  await vi.waitFor(() => expect(backend.rows.has(t.id)).toBe(true), { timeout: 1000 });
  expect(backend.subscribe).toHaveBeenCalledWith(USER, expect.any(Function));
  stop();
});

test('a row the server rejects is set aside and does not block the others', async () => {
  const { backend } = fakeBackend();
  const upsert = backend.upsert;
  backend.upsert = vi.fn(async (table: SyncedTable, batch: Row[]) => {
    if (batch.some((r) => r.title === 'bad'))
      throw new PermanentSyncError('new row violates check constraint');
    return upsert(table, batch);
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
  backend.upsert = vi.fn(async () => {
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

const HABIT = '30000000-0000-4000-8000-000000000001';

function habitLog(date: string): HabitLog {
  const ts = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    userId: null,
    habitId: HABIT,
    date,
    createdAt: ts,
    updatedAt: null,
    clientUpdatedAt: ts,
    deletedAt: null,
  };
}

test('a habit log written offline reaches the server with its table', async () => {
  const { backend } = fakeBackend();
  const log = habitLog('2026-12-05');
  await saveRow('habit_logs', log);
  await pushOutbox(backend, USER);
  expect(backend.tables.habit_logs.get(log.id)).toMatchObject({
    habit_id: HABIT,
    date: '2026-12-05',
    user_id: USER,
  });
  expect(backend.tables.tasks.size).toBe(0);
  expect(await db.outbox.count()).toBe(0);
});

test('pull keeps one cursor per table', async () => {
  const { backend } = fakeBackend();
  const t = remoteRow({ updated_at: '2026-12-05T08:00:00.000Z' });
  backend.tables.tasks.set(t.id, t);
  backend.tables.habits.set(HABIT, {
    id: HABIT,
    user_id: USER,
    name: 'Lire',
    icon: 'book',
    days: [],
    reminder_time: '07:30:00',
    routine_id: null,
    position: 1,
    archived: false,
    created_at: '2026-12-05T07:00:00.000Z',
    updated_at: '2026-12-05T09:00:00.000Z',
    client_updated_at: '2026-12-05T07:00:00.000Z',
    deleted_at: null,
  });
  await pullChanges(backend);
  expect((await db.meta.get('lastPulledAt:tasks'))?.value).toBe('2026-12-05T08:00:00.000Z');
  expect((await db.meta.get('lastPulledAt:habits'))?.value).toBe('2026-12-05T09:00:00.000Z');
  expect(await db.habits.get(HABIT)).toMatchObject({ name: 'Lire', reminderTime: '07:30' });
});

test('pull re-reads 5 seconds before the cursor and applies nothing twice', async () => {
  const { backend } = fakeBackend();
  const r = remoteRow({ updated_at: '2026-12-05T08:00:00.000Z' });
  backend.tables.tasks.set(r.id, r);
  expect((await pullChanges(backend)).applied).toBe(1);
  expect((await pullChanges(backend)).applied).toBe(0);
  expect(backend.fetchSince).toHaveBeenCalledWith('tasks', '2026-12-05T07:59:55.000Z');
});

test('the pending badge counts each changed row once', async () => {
  const t = await createTask({ title: 'Twice', date: '2026-12-05' });
  await toggleTask(t.id);
  await toggleTask(t.id);
  expect(await db.outbox.count()).toBe(3);
  expect(await pendingRows()).toBe(1);
});

test('upgrading from version 1 keeps the tasks cursor', async () => {
  db.close();
  await Dexie.delete('focus');
  const v1 = new Dexie('focus');
  v1.version(1).stores({
    tasks: 'id, date, status, updatedAt, deletedAt',
    outbox: '++seq, rowId',
    meta: 'key',
  });
  await v1.open();
  await v1.table('meta').put({ key: 'lastPulledAt', value: '2026-12-04T10:00:00.000Z' });
  v1.close();
  await db.open();
  expect((await db.meta.get('lastPulledAt:tasks'))?.value).toBe('2026-12-04T10:00:00.000Z');
});

test('a fourth priority refused by the server loses its star and is sent again without it', async () => {
  const { backend } = fakeBackend();
  const upsert = backend.upsert;
  backend.upsert = vi.fn(async (table: SyncedTable, batch: Row[]) => {
    if (batch.some((r) => r.is_priority))
      throw new PermanentSyncError('Trois priorités maximum par jour');
    return upsert(table, batch);
  });
  const t = await createTask({ title: 'Quatrième', date: '2026-12-05', isPriority: true });
  await pushOutbox(backend, USER);
  expect(await db.tasks.get(t.id)).toMatchObject({ isPriority: false });
  expect(await db.outbox.count()).toBe(1);
  await pushOutbox(backend, USER);
  expect(backend.rows.get(t.id)).toMatchObject({ title: 'Quatrième', is_priority: false });
});

test('pull goes past a full page of rows changed in the same instant', async () => {
  const { backend } = fakeBackend();
  const at = '2026-12-05T08:00:00.000Z';
  for (let i = 0; i < PAGE_SIZE + 200; i++) {
    const r = remoteRow({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      updated_at: at,
    });
    backend.tables.tasks.set(r.id, r);
  }
  expect((await pullChanges(backend)).applied).toBe(PAGE_SIZE + 200);
  expect(await db.tasks.count()).toBe(PAGE_SIZE + 200);
});

test('startSync tells when a pull worked, never before', async () => {
  const { backend } = fakeBackend();
  backend.fetchSince = vi.fn(async () => {
    throw new Error('network down');
  });
  const onPulled = vi.fn();
  const stop = startSync(backend, () => USER, { onPulled, intervalMs: 20 });
  await new Promise((r) => setTimeout(r, 50));
  expect(onPulled).not.toHaveBeenCalled();
  backend.fetchSince = vi.fn(async () => []);
  await vi.waitFor(() => expect(onPulled).toHaveBeenCalled(), { timeout: 1000 });
  stop();
});

test('focus sessions map to and from the server row', () => {
  const s: FocusSession = {
    id: 'f1',
    userId: USER,
    taskIds: ['t1', 't2'],
    plannedMin: 50,
    breakMin: 10,
    startedAt: '2026-12-07T10:00:00.000Z',
    endsAt: '2026-12-07T10:53:00.000Z',
    pausedAt: '2026-12-07T10:20:00.000Z',
    focusS: 0,
    status: 'paused',
    outcomeNote: null,
    createdAt: '2026-12-07T10:00:00.000Z',
    updatedAt: null,
    clientUpdatedAt: '2026-12-07T10:20:00.000Z',
    deletedAt: null,
  };
  const r = TABLES.focus_sessions.toRow(s, USER);
  expect(r).toMatchObject({
    task_ids: ['t1', 't2'],
    planned_min: 50,
    break_min: 10,
    started_at: s.startedAt,
    ends_at: s.endsAt,
    paused_at: s.pausedAt,
    focus_s: 0,
    status: 'paused',
    outcome_note: null,
  });
  expect(TABLES.focus_sessions.fromRow({ ...r, updated_at: null })).toEqual(s);
});

test('focus settings travel with the settings row', () => {
  const s: Settings = {
    ...DEFAULT_SETTINGS,
    blockedSites: ['youtube.com'],
    iosShortcutName: 'Travail',
    customFocusMin: 35,
    customBreakMin: 0,
    id: 's1',
    userId: USER,
    createdAt: '2026-12-07T10:00:00.000Z',
    updatedAt: null,
    clientUpdatedAt: '2026-12-07T10:00:00.000Z',
    deletedAt: null,
  };
  const r = TABLES.settings.toRow(s, USER);
  expect(r).toMatchObject({
    blocked_sites: ['youtube.com'],
    ios_shortcut_name: 'Travail',
    custom_focus_min: 35,
    custom_break_min: 0,
  });
  expect(TABLES.settings.fromRow({ ...r, updated_at: null })).toEqual(s);
});

test('upgrading to version 4 gives the stored settings the focus defaults', async () => {
  db.close();
  await Dexie.delete('focus');
  const v3 = new Dexie('focus');
  v3.version(1).stores({
    tasks: 'id, date, status, updatedAt, deletedAt',
    outbox: '++seq, rowId',
    meta: 'key',
  });
  v3.version(2).stores({
    routines: 'id, position',
    habits: 'id, routineId, position',
    habitLogs: 'id, habitId, date, [habitId+date]',
  });
  v3.version(3).stores({ settings: 'id' });
  await v3.open();
  await v3.table('settings').put({ id: 's1', insistence: 'kick', blockedSites: undefined });
  v3.close();
  await db.open();
  expect(await db.settings.get('s1')).toMatchObject({
    insistence: 'kick',
    blockedSites: DEFAULT_SETTINGS.blockedSites,
    iosShortcutName: 'Focus',
    customFocusMin: 40,
    customBreakMin: 8,
  });
});

test('day reviews and postponements round-trip', async () => {
  const t = await createTask({ title: 'Reporté', date: '2026-12-08' });
  const moved = { ...t, postponedCount: 2 };
  expect(toRow(moved, USER).postponed_count).toBe(2);
  expect(fromRow(toRow(moved, USER))).toEqual({ ...moved, userId: USER });
  const r: DayReview = {
    id: 'r1',
    userId: USER,
    date: '2026-12-07',
    validatedAt: '2026-12-07T21:10:00.000Z',
    plannedAt: null,
    summary: {
      percent: 60,
      done: 3,
      total: 5,
      priorities: { done: 1, total: 2 },
      focusMin: 75,
      habits: { done: 1, total: 2 },
    },
    createdAt: '2026-12-07T21:10:00.000Z',
    updatedAt: null,
    clientUpdatedAt: '2026-12-07T21:10:00.000Z',
    deletedAt: null,
  };
  const row = TABLES.day_reviews.toRow(r, USER);
  expect(row).toMatchObject({ date: '2026-12-07', validated_at: r.validatedAt, planned_at: null });
  expect(TABLES.day_reviews.fromRow({ ...row, updated_at: null })).toEqual(r);
});

test('upgrading to version 5 gives tasks a zero count', async () => {
  db.close();
  await Dexie.delete('focus');
  const v4 = new Dexie('focus');
  v4.version(1).stores({
    tasks: 'id, date, status, updatedAt, deletedAt',
    outbox: '++seq, rowId',
    meta: 'key',
  });
  v4.version(4).stores({ focusSessions: 'id, startedAt, status' });
  await v4.open();
  await v4.table('tasks').put({ id: 't1', title: 'Ancienne', date: '2026-12-07' });
  v4.close();
  await db.open();
  expect(await db.tasks.get('t1')).toMatchObject({ title: 'Ancienne', postponedCount: 0 });
});

test('projects and a task in a project round-trip', async () => {
  const p: Project = {
    id: 'p1',
    userId: USER,
    name: 'Agence IA',
    targetDate: '2027-01-31',
    position: 2,
    status: 'active',
    createdAt: '2026-12-09T10:00:00.000Z',
    updatedAt: null,
    clientUpdatedAt: '2026-12-09T10:00:00.000Z',
    deletedAt: null,
  };
  const row = TABLES.projects.toRow(p, USER);
  expect(row).toMatchObject({ name: 'Agence IA', target_date: '2027-01-31', status: 'active' });
  expect(TABLES.projects.fromRow({ ...row, updated_at: null })).toEqual(p);
  const t = await createTask({ title: 'Logo', date: null });
  expect(t).toMatchObject({ projectId: null, projectPosition: null });
  const inProject = { ...t, projectId: 'p1', projectPosition: 3.5 };
  expect(toRow(inProject, USER)).toMatchObject({ project_id: 'p1', project_position: 3.5 });
  expect(fromRow(toRow(inProject, USER))).toEqual({ ...inProject, userId: USER });
});

test('a project is pushed before the tasks that point to it', () => {
  expect(TABLE_ORDER).toContain('projects');
  expect(TABLE_ORDER.indexOf('projects')).toBeLessThan(TABLE_ORDER.indexOf('tasks'));
});

test('upgrading to version 6 puts old tasks in no project', async () => {
  db.close();
  await Dexie.delete('focus');
  const v5 = new Dexie('focus');
  v5.version(1).stores({
    tasks: 'id, date, status, updatedAt, deletedAt',
    outbox: '++seq, rowId',
    meta: 'key',
  });
  v5.version(5).stores({ dayReviews: 'id, date' });
  await v5.open();
  await v5.table('tasks').put({ id: 't1', title: 'Ancienne', date: null, postponedCount: 0 });
  v5.close();
  await db.open();
  expect(await db.tasks.get('t1')).toMatchObject({ projectId: null, projectPosition: null });
});

test('the week of a task and week reviews round-trip', async () => {
  const t = await createTask({ title: 'Logo', date: null });
  expect(t.weekOf).toBeNull();
  const picked = { ...t, weekOf: '2026-12-14' };
  expect(toRow(picked, USER)).toMatchObject({ week_of: '2026-12-14' });
  expect(fromRow(toRow(picked, USER))).toEqual({ ...picked, userId: USER });
  const w: WeekReview = {
    id: 'w1',
    userId: USER,
    weekOf: '2026-12-07',
    validatedAt: '2026-12-13T21:00:00.000Z',
    createdAt: '2026-12-13T21:00:00.000Z',
    updatedAt: null,
    clientUpdatedAt: '2026-12-13T21:00:00.000Z',
    deletedAt: null,
  };
  const row = TABLES.week_reviews.toRow(w, USER);
  expect(row).toMatchObject({ week_of: '2026-12-07', validated_at: w.validatedAt });
  expect(TABLES.week_reviews.fromRow({ ...row, updated_at: null })).toEqual(w);
  expect(TABLE_ORDER).toContain('week_reviews');
});

test('upgrading to version 7 gives old tasks no week', async () => {
  db.close();
  await Dexie.delete('focus');
  const v6 = new Dexie('focus');
  v6.version(1).stores({
    tasks: 'id, date, status, updatedAt, deletedAt',
    outbox: '++seq, rowId',
    meta: 'key',
  });
  v6.version(6).stores({ projects: 'id, position' });
  await v6.open();
  await v6.table('tasks').put({ id: 't1', title: 'Ancienne', date: null, projectId: null });
  v6.close();
  await db.open();
  expect(await db.tasks.get('t1')).toMatchObject({ weekOf: null });
});

test('the evening mark round-trips', async () => {
  const t = await createTask({ title: 'Linge', date: '2026-12-10', evening: true });
  expect(toRow(t, USER)).toMatchObject({ evening: true });
  expect(fromRow(toRow(t, USER))).toEqual({ ...t, userId: USER });
  expect(fromRow({ ...toRow(t, USER), evening: undefined as unknown as boolean }).evening).toBe(
    false,
  );
});

test('upgrading to version 8 turns « Ce soir » 19:00 tasks into evening tasks', async () => {
  db.close();
  await Dexie.delete('focus');
  const v7 = new Dexie('focus');
  v7.version(1).stores({
    tasks: 'id, date, status, updatedAt, deletedAt',
    outbox: '++seq, rowId',
    meta: 'key',
  });
  v7.version(7).stores({ projects: 'id, position', weekReviews: 'id, weekOf' });
  await v7.open();
  const today = localDate();
  const base = { title: 'Linge', status: 'open', time: '19:00', weekOf: null };
  await v7.table('tasks').bulkPut([
    { ...base, id: 't1', date: today },
    { ...base, id: 't2', date: addDays(today, -1) },
    { ...base, id: 't3', date: today, status: 'done' },
    { ...base, id: 't4', date: today, time: '09:00' },
  ]);
  v7.close();
  await db.open();
  expect(await db.tasks.get('t1')).toMatchObject({ evening: true, time: null });
  expect(await db.tasks.get('t2')).toMatchObject({ evening: false, time: '19:00' });
  expect(await db.tasks.get('t3')).toMatchObject({ evening: false, time: '19:00' });
  expect(await db.tasks.get('t4')).toMatchObject({ evening: false, time: '09:00' });
});

test('planned_on round-trips', async () => {
  const t = await createTask({ title: 'Rapport', date: '2026-12-20' });
  expect(toRow(t, USER)).toMatchObject({ planned_on: '2026-12-20' });
  expect(fromRow(toRow(t, USER))).toEqual({ ...t, userId: USER });
  expect(
    fromRow({ ...toRow(t, USER), planned_on: undefined as unknown as null }).plannedOn,
  ).toBeNull();
});

test('upgrading to version 9 uses the same cutoff day as the server, whenever it runs', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 20, 9)); // a device upgrading ten days after the cutoff
  db.close();
  await Dexie.delete('focus');
  const old = new Dexie('focus');
  old.version(1).stores({
    tasks: 'id, date, status, updatedAt, deletedAt',
    outbox: '++seq, rowId',
    meta: 'key',
  });
  old.version(8).stores({ projects: 'id, position', weekReviews: 'id, weekOf' });
  await old.open();
  const created = new Date(2026, 11, 7, 12).toISOString();
  await old.table('tasks').bulkPut([
    {
      id: 'ahead',
      title: 'Rapport',
      status: 'open',
      weekOf: null,
      evening: false,
      date: '2026-12-14',
      createdAt: created,
    },
    {
      id: 'late',
      title: 'Devis',
      status: 'open',
      weekOf: null,
      evening: false,
      date: '2026-12-09',
      createdAt: created,
    },
    {
      id: 'someday',
      title: 'Cave',
      status: 'open',
      weekOf: null,
      evening: false,
      date: null,
      createdAt: created,
    },
  ]);
  old.close();
  await db.open();
  vi.useRealTimers();
  expect((await db.tasks.get('ahead'))!.plannedOn).toBe('2026-12-14');
  expect((await db.tasks.get('late'))!.plannedOn).toBe('2026-12-07');
  expect((await db.tasks.get('someday'))!.plannedOn).toBeNull();
});
