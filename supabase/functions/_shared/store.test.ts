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
    const keep = (f: (r: Row) => boolean) => ((out = out.filter(f)), q);
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => keep((r) => r[c] === v),
      is: (c: string, v: unknown) => keep((r) => (r[c] ?? null) === v),
      not: (c: string) => keep((r) => (r[c] ?? null) !== null),
      in: (c: string, vs: unknown[]) => keep((r) => vs.includes(r[c])),
      gte: (c: string, v: string) => keep((r) => r[c] != null && (r[c] as string) >= v),
      lte: (c: string, v: string) => keep((r) => r[c] != null && (r[c] as string) <= v),
      maybeSingle: async () => ({ data: out[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) =>
        Promise.resolve({ data: out, error: null }).then(ok, ko),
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
