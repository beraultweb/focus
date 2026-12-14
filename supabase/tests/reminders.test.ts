// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite';
import { A, B, asUser, freshDb } from './helpers';

const S1 = '50000000-0000-4000-8000-000000000001';
const S2 = '50000000-0000-4000-8000-000000000002';

const errorCode = async (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: { code?: string }) => e.code,
  );

async function upsertSettings(
  db: PGlite,
  id: string,
  user: string,
  insistence: string,
  at: string,
) {
  await db.query(
    `insert into public.settings (id, user_id, insistence, client_updated_at) values ($1, $2, $3, $4)
     on conflict (id) do update set insistence = excluded.insistence,
       client_updated_at = excluded.client_updated_at`,
    [id, user, insistence, at],
  );
}

async function subscribe(db: PGlite, user: string, endpoint: string) {
  await db.query(
    `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, device_label)
     values ($1, $2, 'k', 'a', 'iPhone')
     on conflict (user_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth`,
    [user, endpoint],
  );
}

describe('reminders schema', () => {
  test('settings keep the newer write and one row per user', async () => {
    const db = await freshDb();
    await upsertSettings(db, S1, A, 'kick', '2026-12-06T10:05:00Z');
    await upsertSettings(db, S1, A, 'gentle', '2026-12-06T10:00:00Z');
    const r = await db.query<{ insistence: string; morning_time: string; quiet_end: string }>(
      'select insistence, morning_time, quiet_end from public.settings',
    );
    expect(r.rows).toEqual([
      { insistence: 'kick', morning_time: '08:00:00', quiet_end: '07:30:00' },
    ]);
    expect(await errorCode(upsertSettings(db, S2, A, 'normal', '2026-12-06T10:10:00Z'))).toBe(
      '23505',
    );
    expect(await errorCode(upsertSettings(db, S2, B, 'loud', '2026-12-06T10:10:00Z'))).toBe(
      '23514',
    );
  });

  test('each user only sees their own settings and subscriptions', async () => {
    const db = await freshDb();
    await upsertSettings(db, S2, B, 'kick', '2026-12-06T10:00:00Z');
    await subscribe(db, B, 'https://push.example/b');
    await asUser(db, A);
    expect((await db.query('select * from public.settings')).rows).toHaveLength(0);
    expect((await db.query('select * from public.push_subscriptions')).rows).toHaveLength(0);
    await upsertSettings(db, S1, A, 'gentle', '2026-12-06T10:00:00Z');
    await subscribe(db, A, 'https://push.example/a');
    expect((await db.query('select * from public.settings')).rows).toHaveLength(1);
    expect((await db.query('select * from public.push_subscriptions')).rows).toHaveLength(1);
  });

  test('a subscription is saved once per endpoint', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await subscribe(db, A, 'https://push.example/a');
    await subscribe(db, A, 'https://push.example/a');
    expect((await db.query('select * from public.push_subscriptions')).rows).toHaveLength(1);
  });

  test('the app cannot write the reminder log', async () => {
    const db = await freshDb();
    await asUser(db, A);
    const insert = db.query(
      `insert into public.reminder_log (user_id, key, step) values ($1, 'task:x:2026-12-06:s1', 's1')`,
      [A],
    );
    expect(await errorCode(insert)).toBe('42501');
  });

  test('a reminder key is logged once per user', async () => {
    const db = await freshDb();
    const log = (user: string) =>
      db.query(
        `insert into public.reminder_log (user_id, key, step) values ($1, 'task:x:2026-12-06:s1', 's1')`,
        [user],
      );
    await log(A);
    expect(await errorCode(log(A))).toBe('23505');
    expect(await errorCode(log(B))).toBeNull();
    await asUser(db, A);
    expect((await db.query('select key from public.reminder_log')).rows).toHaveLength(1);
  });

  test('the reminder function (service_role) reads what it needs and writes the log', async () => {
    const db = await freshDb();
    await subscribe(db, A, 'https://push.example/a');
    await db.exec('set role service_role');
    for (const table of ['tasks', 'habits', 'routines', 'habit_logs', 'settings']) {
      expect((await db.query(`select * from public.${table}`)).rows, table).toEqual([]);
    }
    expect((await db.query('select * from public.push_subscriptions')).rows).toHaveLength(1);
    await db.query(
      `insert into public.reminder_log (user_id, key, step) values ($1, 'task:x:2026-12-06:s1', 's1')`,
      [A],
    );
    expect((await db.query('select key from public.reminder_log')).rows).toHaveLength(1);
    await db.query(`update public.reminder_log set push_result = 'error 403'`);
    expect((await db.query('select push_result from public.reminder_log')).rows).toEqual([
      { push_result: 'error 403' },
    ]);
    expect(
      await db.query(`update public.reminder_log set key = 'other'`).then(
        () => null,
        (e: { code?: string }) => e.code,
      ),
    ).toBe('42501');
    await db.query('delete from public.push_subscriptions');
    expect((await db.query('select * from public.push_subscriptions')).rows).toHaveLength(0);
  });

  test('the reminder function can give back a reminder it could not send', async () => {
    const db = await freshDb();
    await db.exec('set role service_role');
    await db.query(
      `insert into public.reminder_log (user_id, key, step) values ($1, 'task:x:2026-12-06:s1', 's1')`,
      [A],
    );
    await db.query(`delete from public.reminder_log where key = 'task:x:2026-12-06:s1'`);
    expect((await db.query('select * from public.reminder_log')).rows).toHaveLength(0);
  });
});
