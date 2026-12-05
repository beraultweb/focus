// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const R1 = '20000000-0000-4000-8000-000000000001';
const H1 = '30000000-0000-4000-8000-000000000001';
const L1 = '40000000-0000-4000-8000-000000000001';
const L2 = '40000000-0000-4000-8000-000000000002';
const id = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

async function freshDb() {
  const db = new PGlite();
  await db.exec(readFileSync('supabase/tests/supabase-shim.sql', 'utf8'));
  for (const f of readdirSync('supabase/migrations').sort()) {
    await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  }
  await db.exec(`insert into auth.users (id) values ('${A}'), ('${B}')`);
  return db;
}

async function asUser(db: PGlite, user: string) {
  await db.exec(
    `set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`,
  );
}

async function seedHabit(db: PGlite, user = A) {
  await db.query(
    `insert into public.routines (id, user_id, name, client_updated_at) values ($1, $2, 'Matin', now())`,
    [R1, user],
  );
  await db.query(
    `insert into public.habits (id, user_id, name, routine_id, client_updated_at)
     values ($1, $2, 'Lire', $3, now())`,
    [H1, user, R1],
  );
}

const upserts: Record<string, (db: PGlite, name: string, at: string) => Promise<unknown>> = {
  routines: (db, name, at) =>
    db.query(
      `insert into public.routines (id, user_id, name, client_updated_at) values ($1, $2, $3, $4)
       on conflict (id) do update set name = excluded.name, client_updated_at = excluded.client_updated_at`,
      [R1, A, name, at],
    ),
  habits: (db, name, at) =>
    db.query(
      `insert into public.habits (id, user_id, name, client_updated_at) values ($1, $2, $3, $4)
       on conflict (id) do update set name = excluded.name, client_updated_at = excluded.client_updated_at`,
      [H1, A, name, at],
    ),
};

async function nameOf(db: PGlite, table: string) {
  const r = await db.query<{ name: string }>(`select name from public.${table}`);
  return r.rows[0]?.name;
}

describe('daily core schema', () => {
  test.each(['routines', 'habits'])('%s keep the newer write', async (table) => {
    const db = await freshDb();
    await upserts[table](db, 'newer', '2026-12-05T10:05:00Z');
    await upserts[table](db, 'older', '2026-12-05T10:00:00Z');
    expect(await nameOf(db, table)).toBe('newer');
    await upserts[table](db, 'newest', '2026-12-05T10:10:00Z');
    expect(await nameOf(db, table)).toBe('newest');
  });

  test('habit_logs keep the newer write', async () => {
    const db = await freshDb();
    await seedHabit(db);
    const log = (deleted: string | null, at: string) =>
      db.query(
        `insert into public.habit_logs (id, user_id, habit_id, date, deleted_at, client_updated_at)
         values ($1, $2, $3, '2026-12-05', $4, $5)
         on conflict (id) do update set deleted_at = excluded.deleted_at,
           client_updated_at = excluded.client_updated_at`,
        [L1, A, H1, deleted, at],
      );
    await log('2026-12-05T10:05:00Z', '2026-12-05T10:05:00Z');
    await log(null, '2026-12-05T10:00:00Z');
    const r = await db.query<{ deleted_at: Date | null }>(
      'select deleted_at from public.habit_logs',
    );
    expect(r.rows[0].deleted_at).not.toBeNull();
  });

  test('each user only sees their own habits', async () => {
    const db = await freshDb();
    await seedHabit(db, B);
    await asUser(db, A);
    expect((await db.query('select id from public.habits')).rows).toHaveLength(0);
    expect((await db.query('select id from public.routines')).rows).toHaveLength(0);
    await expect(
      db.query(
        `insert into public.habits (id, user_id, name, client_updated_at) values ($1, $2, 'x', now())`,
        [id(99), B],
      ),
    ).rejects.toThrow();
  });

  test('a habit cannot be logged twice on the same day', async () => {
    const db = await freshDb();
    await seedHabit(db);
    const insert = (logId: string) =>
      db.query(
        `insert into public.habit_logs (id, user_id, habit_id, date, client_updated_at)
         values ($1, $2, $3, '2026-12-05', now())`,
        [logId, A, H1],
      );
    await insert(L1);
    await expect(insert(L2)).rejects.toMatchObject({ code: '23505' });
  });

  test('habit days only accept ISO weekdays', async () => {
    const db = await freshDb();
    await expect(
      db.query(
        `insert into public.habits (id, user_id, name, days, client_updated_at) values ($1, $2, 'x', '{0}', now())`,
        [H1, A],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  test('a fourth open priority on the same day is refused', async () => {
    const db = await freshDb();
    await asUser(db, A);
    const task = (n: number, extra: { date?: string; status?: string; deleted?: string } = {}) =>
      db.query(
        `insert into public.tasks (id, title, date, is_priority, status, deleted_at, client_updated_at)
         values ($1, $2, $3, true, $4, $5, now())`,
        [id(n), `p${n}`, extra.date ?? '2026-12-05', extra.status ?? 'open', extra.deleted ?? null],
      );
    await task(1);
    await task(2);
    await task(3);
    await expect(task(4)).rejects.toMatchObject({ code: '23514' });
    await task(5, { status: 'done' });
    await task(6, { deleted: '2026-12-05T10:00:00Z' });
    await task(7, { date: '2026-12-06' });
    // Re-saving one of the three priorities is not a fourth.
    await db.query(`update public.tasks set title = 'p1 edited' where id = $1`, [id(1)]);
  });

  test('tasks last-write-wins still works through the shared trigger', async () => {
    const db = await freshDb();
    const up = (title: string, at: string) =>
      db.query(
        `insert into public.tasks (id, user_id, title, client_updated_at) values ($1, $2, $3, $4)
         on conflict (id) do update set title = excluded.title, client_updated_at = excluded.client_updated_at`,
        [id(1), A, title, at],
      );
    await up('newer', '2026-12-05T10:05:00Z');
    await up('older', '2026-12-05T10:00:00Z');
    const r = await db.query<{ title: string }>('select title from public.tasks');
    expect(r.rows[0].title).toBe('newer');
    const fn = await db.query(`select 1 from pg_proc where proname = 'tasks_lww'`);
    expect(fn.rows).toHaveLength(0);
  });
});
