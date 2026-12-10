// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { A } from './helpers';

const PLANNED_ON = '20261213120000_planned_on.sql';
const T1 = '63000000-0000-4000-8000-000000000001';
const T2 = '63000000-0000-4000-8000-000000000002';
const T3 = '63000000-0000-4000-8000-000000000003';

/** Every migration before planned_on, then rows, then the planned_on migration. */
async function dbBeforePlannedOn(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(readFileSync('supabase/tests/supabase-shim.sql', 'utf8'));
  for (const f of readdirSync('supabase/migrations').sort()) {
    if (f.endsWith('_cron.sql') || f >= PLANNED_ON) continue;
    await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  }
  await db.exec(`insert into auth.users (id) values ('${A}')`);
  return db;
}

const insert = (db: PGlite, id: string, date: string | null, createdAt: string) =>
  db.query(
    `insert into public.tasks (id, user_id, title, date, created_at, client_updated_at)
     values ($1, '${A}', 'Rapport', $2::date, $3::timestamptz, '2026-12-01T09:00:00Z')`,
    [id, date, createdAt],
  );

test('planned_on: the date from the cutoff on, the older of date and creation day before, null without date', async () => {
  const db = await dbBeforePlannedOn();
  await insert(db, T1, '2026-12-14', '2026-12-07T10:00:00Z');
  await insert(db, T2, '2026-12-09', '2026-11-20T10:00:00Z');
  await insert(db, T3, null, '2026-11-20T10:00:00Z');
  await db.exec(readFileSync(`supabase/migrations/${PLANNED_ON}`, 'utf8'));
  const { rows } = await db.query<{ id: string; planned_on: string | null; cua: string }>(
    `select id, planned_on::text, client_updated_at::text as cua from public.tasks order by id`,
  );
  expect(rows.map((r) => r.planned_on)).toEqual(['2026-12-14', '2026-11-20', null]);
  // Not a user's edit: a change waiting on a device is not beaten by the migration.
  expect(new Set(rows.map((r) => new Date(r.cua).toISOString()))).toEqual(
    new Set(['2026-12-01T09:00:00.000Z']),
  );
});
