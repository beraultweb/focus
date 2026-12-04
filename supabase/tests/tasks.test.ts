// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const T1 = '10000000-0000-4000-8000-000000000001';

async function freshDb() {
  const db = new PGlite();
  await db.exec(readFileSync('supabase/tests/supabase-shim.sql', 'utf8'));
  for (const f of readdirSync('supabase/migrations').sort()) {
    await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  }
  await db.exec(`insert into auth.users (id) values ('${A}'), ('${B}')`);
  return db;
}

type Row = { title: string; client_updated_at: string; deleted_at?: string | null };

async function upsert(db: PGlite, user: string, id: string, row: Row) {
  await db.query(
    `insert into public.tasks (id, user_id, title, client_updated_at, deleted_at)
     values ($1, $2, $3, $4, $5)
     on conflict (id) do update set title = excluded.title,
       client_updated_at = excluded.client_updated_at, deleted_at = excluded.deleted_at`,
    [id, user, row.title, row.client_updated_at, row.deleted_at ?? null],
  );
}

async function get(db: PGlite, id: string) {
  const r = await db.query<{ title: string; updated_at: Date; deleted_at: Date | null }>(
    'select title, updated_at, deleted_at from public.tasks where id = $1',
    [id],
  );
  return r.rows[0];
}

describe('tasks table', () => {
  test('newer upsert wins', async () => {
    const db = await freshDb();
    await upsert(db, A, T1, { title: 'v1', client_updated_at: '2026-12-03T10:00:00Z' });
    await upsert(db, A, T1, { title: 'v2', client_updated_at: '2026-12-03T10:05:00Z' });
    expect((await get(db, T1)).title).toBe('v2');
  });

  test('older upsert is ignored', async () => {
    const db = await freshDb();
    await upsert(db, A, T1, { title: 'newer', client_updated_at: '2026-12-03T10:05:00Z' });
    const before = await get(db, T1);
    await upsert(db, A, T1, { title: 'older', client_updated_at: '2026-12-03T10:00:00Z' });
    const after = await get(db, T1);
    expect(after.title).toBe('newer');
    expect(after.updated_at.getTime()).toBe(before.updated_at.getTime());
  });

  test('older upsert cannot undelete', async () => {
    const db = await freshDb();
    await upsert(db, A, T1, {
      title: 'gone',
      client_updated_at: '2026-12-03T10:05:00Z',
      deleted_at: '2026-12-03T10:05:00Z',
    });
    await upsert(db, A, T1, { title: 'gone', client_updated_at: '2026-12-03T10:00:00Z' });
    expect((await get(db, T1)).deleted_at).not.toBeNull();
  });

  test('title must not be empty', async () => {
    const db = await freshDb();
    await expect(
      upsert(db, A, T1, { title: '', client_updated_at: '2026-12-03T10:00:00Z' }),
    ).rejects.toThrow();
  });

  test("rls hides other users' rows", async () => {
    const db = await freshDb();
    await upsert(db, B, T1, { title: 'secret of B', client_updated_at: '2026-12-03T10:00:00Z' });
    await db.exec(
      `set role authenticated; select set_config('request.jwt.claim.sub', '${A}', false);`,
    );
    const seen = await db.query('select id from public.tasks');
    expect(seen.rows).toHaveLength(0);
    const upd = await db.query(`update public.tasks set title = 'hacked' where id = '${T1}'`);
    expect(upd.affectedRows ?? 0).toBe(0);
    await db.exec('reset role');
    expect((await get(db, T1)).title).toBe('secret of B');
  });

  test('a user can only insert rows for themselves', async () => {
    const db = await freshDb();
    await db.exec(
      `set role authenticated; select set_config('request.jwt.claim.sub', '${A}', false);`,
    );
    await expect(
      upsert(db, B, T1, { title: 'forged', client_updated_at: '2026-12-03T10:00:00Z' }),
    ).rejects.toThrow();
  });
});
