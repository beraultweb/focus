import type { SupabaseClient } from '@supabase/supabase-js';
import { occurrenceId } from './recurrence.ts';
import { plannedReminders } from './reminders.ts';
import { supabaseStore } from './store.ts';
import { zonedInstant } from './time.ts';

type Row = Record<string, unknown>;
const U = 'u1';
const D = '2026-12-07';

/** Enough of the Supabase query builder for the store: filters run on rows in memory. */
function fakeDb(tables: Record<string, Row[]>): SupabaseClient {
  const query = (rows: Row[]) => {
    let out = [...rows];
    let changes: Row | null = null;
    const keep = (f: (r: Row) => boolean) => ((out = out.filter(f)), q);
    const q = {
      select: () => q,
      update: (values: Row) => ((changes = values), q),
      eq: (c: string, v: unknown) => keep((r) => r[c] === v),
      is: (c: string, v: unknown) => keep((r) => (r[c] ?? null) === v),
      not: (c: string) => keep((r) => (r[c] ?? null) !== null),
      in: (c: string, vs: unknown[]) => keep((r) => vs.includes(r[c])),
      gte: (c: string, v: string) => keep((r) => r[c] != null && (r[c] as string) >= v),
      lte: (c: string, v: string) => keep((r) => r[c] != null && (r[c] as string) <= v),
      maybeSingle: async () => ({ data: out[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => {
        if (changes) for (const r of out) Object.assign(r, changes);
        return Promise.resolve({ data: out, error: null }).then(ok, ko);
      },
    };
    return q;
  };
  return { from: (name: string) => query(tables[name] ?? []) } as unknown as SupabaseClient;
}

const taskRow = (p: Row): Row => ({
  user_id: U,
  title: 'Sport',
  date: null,
  time: '19:00:00',
  deadline_at: null,
  needs_prep: false,
  is_priority: false,
  status: 'open',
  recurrence: null,
  template_id: null,
  created_at: '2026-12-01T09:00:00Z',
  deleted_at: null,
  ...p,
});

test('an occurrence moved off today hides its template', async () => {
  const moved = occurrenceId('tpl-a', D);
  const inbox = occurrenceId('tpl-b', D);
  const db = fakeDb({
    tasks: [
      taskRow({ id: 'tpl-a', recurrence: { freq: 'daily' } }),
      taskRow({ id: 'tpl-b', recurrence: { freq: 'daily' } }),
      taskRow({ id: moved, date: '2026-12-14', template_id: 'tpl-a' }),
      taskRow({ id: inbox, date: null, template_id: 'tpl-b' }),
    ],
    push_subscriptions: [{ id: 's1', user_id: U, endpoint: 'e', p256dh: 'k', auth: 'a' }],
  });
  const { data } = await supabaseStore(db).loadUser(U, zonedInstant(D, '08:00', 'Europe/Paris'));
  const today = plannedReminders(D, data).map((r) => r.targetId);
  expect(today).not.toContain(moved);
  expect(today).not.toContain(inbox);
});

test('tasks come with their duration', async () => {
  const db = fakeDb({
    tasks: [taskRow({ id: 't1', date: D, time: '09:00:00', estimate_min: 45 })],
    push_subscriptions: [{ id: 's1', user_id: U, endpoint: 'e', p256dh: 'k', auth: 'a' }],
  });
  const { data } = await supabaseStore(db).loadUser(U, zonedInstant(D, '08:00', 'Europe/Paris'));
  expect(data.tasks.find((t) => t.id === 't1')?.estimateMin).toBe(45);
});

test('the current focus session is the latest started in the last day', async () => {
  const now = new Date('2026-12-07T10:10:00Z');
  const focusRow = (p: Row): Row => ({
    user_id: U,
    task_ids: ['t1'],
    planned_min: 25,
    break_min: 5,
    paused_at: null,
    focus_s: 0,
    status: 'running',
    outcome_note: null,
    deleted_at: null,
    ...p,
  });
  const db = fakeDb({
    tasks: [taskRow({ id: 't1', title: 'Dossier', date: '2026-12-07' })],
    focus_sessions: [
      focusRow({ id: 'old', started_at: '2026-12-06T09:00:00Z', ends_at: '2026-12-06T09:25:00Z' }),
      focusRow({ id: 'a', started_at: '2026-12-07T09:00:00Z', ends_at: '2026-12-07T09:25:00Z' }),
      focusRow({ id: 'b', started_at: '2026-12-07T10:00:00Z', ends_at: '2026-12-07T10:25:00Z' }),
      focusRow({
        id: 'gone',
        started_at: '2026-12-07T10:05:00Z',
        ends_at: '2026-12-07T10:30:00Z',
        deleted_at: '2026-12-07T10:06:00Z',
      }),
      focusRow({ id: 'other', user_id: 'u2', started_at: '2026-12-07T10:08:00Z', ends_at: 'x' }),
    ],
    push_subscriptions: [{ id: 's1', user_id: U, endpoint: 'e', p256dh: 'k', auth: 'a' }],
  });
  const { data } = await supabaseStore(db).loadUser(U, now);
  expect(data.focus).toMatchObject({
    session: { id: 'b', taskIds: ['t1'], endsAt: '2026-12-07T10:25:00Z', status: 'running' },
    taskTitle: 'Dossier',
  });
  const empty = fakeDb({ push_subscriptions: [] });
  expect((await supabaseStore(empty).loadUser(U, now)).data.focus).toBeNull();

  // A task id that is someone else's (not loaded with the user's tasks): no title from it.
  const foreign = fakeDb({
    tasks: [taskRow({ id: 'x9', user_id: 'u2', title: 'Pas à toi', date: '2026-11-01' })],
    focus_sessions: [
      focusRow({
        id: 'c',
        task_ids: ['x9'],
        started_at: '2026-12-07T10:00:00Z',
        ends_at: '2026-12-07T10:25:00Z',
      }),
    ],
    push_subscriptions: [],
  });
  const lookup = (await supabaseStore(foreign).loadUser(U, now)).data.focus;
  expect(lookup?.session.id).toBe('c');
  expect(lookup?.taskTitle).toBeNull();
});

test('loadUser returns the validated review days', async () => {
  const now = zonedInstant(D, '21:00', 'Europe/Paris');
  const db = fakeDb({
    day_reviews: [
      { user_id: U, date: '2026-12-06', deleted_at: null },
      { user_id: U, date: '2026-12-05', deleted_at: null },
      { user_id: U, date: D, deleted_at: '2026-12-07T19:00:00Z' },
      { user_id: 'u2', date: D, deleted_at: null },
    ],
    push_subscriptions: [],
  });
  const { data } = await supabaseStore(db).loadUser(U, now);
  expect(data.reviewed).toEqual(['2026-12-06']);
});

test('the push result is written on its reminder only', async () => {
  const log = [
    { user_id: U, key: 'review::2026-12-07:evening', push_result: null },
    { user_id: U, key: 'task:t1:2026-12-07:t', push_result: null },
    { user_id: 'u2', key: 'review::2026-12-07:evening', push_result: null },
  ];
  await supabaseStore(fakeDb({ reminder_log: log })).recordResult(
    U,
    'review::2026-12-07:evening',
    'error 403',
  );
  expect(log.map((r) => r.push_result)).toEqual(['error 403', null, null]);
});

test('tasks come with their first planned day and postpones; habits with their creation', async () => {
  const db = fakeDb({
    tasks: [taskRow({ id: 't1', date: D, planned_on: '2026-12-01', postponed_count: 4 })],
    habits: [
      {
        id: 'h1',
        user_id: U,
        name: 'Lire',
        days: [],
        reminder_time: null,
        routine_id: null,
        archived: false,
        created_at: '2026-11-20T09:00:00Z',
        deleted_at: null,
      },
    ],
    push_subscriptions: [{ id: 's1', user_id: U, endpoint: 'e', p256dh: 'k', auth: 'a' }],
  });
  const { data } = await supabaseStore(db).loadUser(U, zonedInstant(D, '08:00', 'Europe/Paris'));
  expect(data.tasks.find((t) => t.id === 't1')).toMatchObject({
    plannedOn: '2026-12-01',
    postponedCount: 4,
  });
  expect(data.habits[0].createdAt).toBe('2026-11-20T09:00:00Z');
});

test('the coach sees old open tasks, Monday sleeping tasks and two weeks of checks', async () => {
  const MON = '2026-12-14';
  const db = fakeDb({
    tasks: [
      taskRow({ id: 'old', date: '2026-12-01', planned_on: '2026-12-01' }),
      taskRow({ id: 'oldDone', date: '2026-12-01', status: 'done' }),
      taskRow({ id: 'sleepy', created_at: '2026-11-20T09:00:00Z' }),
      taskRow({ id: 'fresh', created_at: '2026-12-10T09:00:00Z' }),
    ],
    habit_logs: [
      { habit_id: 'h1', user_id: U, date: '2026-12-01', deleted_at: null },
      { habit_id: 'h1', user_id: U, date: '2026-11-20', deleted_at: null },
    ],
    push_subscriptions: [{ id: 's1', user_id: U, endpoint: 'e', p256dh: 'k', auth: 'a' }],
  });
  const load = (day: string) =>
    supabaseStore(db).loadUser(U, zonedInstant(day, '08:00', 'Europe/Paris'));
  const monday = (await load(MON)).data;
  expect(monday.tasks.map((t) => t.id).sort()).toEqual(['old', 'sleepy']);
  expect(monday.logs.map((l) => l.date)).toEqual(['2026-12-01']);
  const tuesday = (await load('2026-12-15')).data;
  expect(tuesday.tasks.map((t) => t.id)).toEqual(['old']);
});
