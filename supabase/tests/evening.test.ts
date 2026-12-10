// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { A, asUser, freshDb } from './helpers';

const EVENING = '20261212120000_evening.sql';
const T1 = '62000000-0000-4000-8000-000000000001';
const T2 = '62000000-0000-4000-8000-000000000002';
const T3 = '62000000-0000-4000-8000-000000000003';

/** Every migration before « Ce soir », then rows, then the « Ce soir » migration. */
async function dbBeforeEvening(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(readFileSync('supabase/tests/supabase-shim.sql', 'utf8'));
  for (const f of readdirSync('supabase/migrations').sort()) {
    if (f.endsWith('_cron.sql') || f >= EVENING) continue;
    await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  }
  await db.exec(`insert into auth.users (id) values ('${A}')`);
  return db;
}

const insert = (db: PGlite, id: string, date: string, status = 'open') =>
  db.query(
    `insert into public.tasks (id, user_id, title, date, time, status, client_updated_at)
     values ($1, '${A}', 'Linge', $2::date, '19:00', $3, '2026-12-01T09:00:00Z')`,
    [id, date, status],
  );

describe('« Ce soir » migration', () => {
  test('open tasks from today on at 19:00 become evening tasks; past or done ones keep 19:00', async () => {
    const db = await dbBeforeEvening();
    const today = (await db.query<{ d: string }>(`select current_date::text as d`)).rows[0].d;
    const yesterday = (await db.query<{ d: string }>(`select (current_date - 1)::text as d`))
      .rows[0].d;
    await insert(db, T1, today);
    await insert(db, T2, yesterday);
    await insert(db, T3, today, 'done');
    await db.exec(readFileSync(`supabase/migrations/${EVENING}`, 'utf8'));
    const { rows } = await db.query<{ id: string; evening: boolean; time: string | null }>(
      `select id, evening, time::text from public.tasks order by id`,
    );
    expect(rows).toEqual([
      { id: T1, evening: true, time: null },
      { id: T2, evening: false, time: '19:00:00' },
      { id: T3, evening: false, time: '19:00:00' },
    ]);
  });

  test('a task keeps its evening mark', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await db.query(
      `insert into public.tasks (id, user_id, title, evening, client_updated_at)
       values ($1, auth.uid(), 'Linge', true, '2026-12-10T09:00:00Z')`,
      [T1],
    );
    const { rows } = await db.query<{ evening: boolean }>(`select evening from public.tasks`);
    expect(rows[0].evening).toBe(true);
  });
});
