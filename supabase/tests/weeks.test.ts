// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite';
import { A, B, asUser, freshDb } from './helpers';

const W1 = '60000000-0000-4000-8000-000000000001';
const W2 = '60000000-0000-4000-8000-000000000002';
const T1 = '61000000-0000-4000-8000-000000000001';

const errorCode = async (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: { code?: string }) => e.code,
  );

const insertWeek = (db: PGlite, id: string) =>
  db.query(
    `insert into public.week_reviews (id, user_id, week_of, validated_at, client_updated_at)
     values ($1, auth.uid(), '2026-12-07', '2026-12-13T21:00:00Z', '2026-12-13T21:00:00Z')`,
    [id],
  );

describe('week schema', () => {
  test('week reviews are private to their owner', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await insertWeek(db, W1);
    await asUser(db, B);
    expect((await db.query('select * from public.week_reviews')).rows).toHaveLength(0);
  });

  test('one week review per user and week', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await insertWeek(db, W1);
    expect(await errorCode(insertWeek(db, W2))).toBe('23505');
  });

  test('a task keeps the week it was picked for', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await db.query(
      `insert into public.tasks (id, user_id, title, week_of, client_updated_at)
       values ($1, auth.uid(), 'Logo', '2026-12-14', '2026-12-13T21:00:00Z')`,
      [T1],
    );
    const { rows } = await db.query<{ week_of: string }>(`select week_of::text from public.tasks`);
    expect(rows[0].week_of).toBe('2026-12-14');
  });
});
