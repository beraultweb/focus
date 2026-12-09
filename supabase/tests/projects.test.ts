// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite';
import { A, B, asUser, freshDb } from './helpers';

const P1 = '90000000-0000-4000-8000-000000000001';
const T1 = '91000000-0000-4000-8000-000000000001';

const errorCode = async (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: { code?: string }) => e.code,
  );

function upsertProject(
  db: PGlite,
  values: { name?: string; status?: string; at: string },
): Promise<unknown> {
  return db.query(
    `insert into public.projects (id, user_id, name, target_date, status, client_updated_at)
     values ($1, auth.uid(), $2, '2027-01-31', $3, $4)
     on conflict (id) do update set name = excluded.name, status = excluded.status,
       client_updated_at = excluded.client_updated_at`,
    [P1, values.name ?? 'Agence IA', values.status ?? 'active', values.at],
  );
}

describe('projects schema', () => {
  test('projects are private to their owner', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await upsertProject(db, { at: '2026-12-09T10:00:00Z' });
    await asUser(db, B);
    expect((await db.query('select * from public.projects')).rows).toHaveLength(0);
    const r = await db.query(`update public.projects set name = 'Pris'`);
    expect(r.affectedRows).toBe(0);
  });

  test('projects keep the newer write', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await upsertProject(db, { name: 'Récent', at: '2026-12-09T10:05:00Z' });
    await upsertProject(db, { name: 'Ancien', at: '2026-12-09T10:01:00Z' });
    const { rows } = await db.query<{ name: string }>('select name from public.projects');
    expect(rows[0].name).toBe('Récent');
  });

  test('a project is active, done or archived', async () => {
    const db = await freshDb();
    await asUser(db, A);
    expect(
      await errorCode(upsertProject(db, { status: 'paused', at: '2026-12-09T10:00:00Z' })),
    ).toBe('23514');
  });

  test('a task belongs to a project, in order, until the project is deleted', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await upsertProject(db, { at: '2026-12-09T10:00:00Z' });
    await db.query(
      `insert into public.tasks (id, user_id, title, project_id, project_position, client_updated_at)
       values ($1, auth.uid(), 'Logo', $2, 3.5, '2026-12-09T10:00:00Z')`,
      [T1, P1],
    );
    const before = await db.query<{ project_id: string; project_position: number }>(
      'select project_id, project_position from public.tasks',
    );
    expect(before.rows[0]).toEqual({ project_id: P1, project_position: 3.5 });
    await db.query('delete from public.projects');
    const after = await db.query<{ project_id: string | null }>(
      'select project_id from public.tasks',
    );
    expect(after.rows[0].project_id).toBeNull();
  });
});
