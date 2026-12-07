// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite';
import { A, B, asUser, freshDb } from './helpers';

const R1 = '80000000-0000-4000-8000-000000000001';
const R2 = '80000000-0000-4000-8000-000000000002';
const T1 = '70000000-0000-4000-8000-000000000001';

const errorCode = async (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: { code?: string }) => e.code,
  );

async function upsertReview(
  db: PGlite,
  values: { id?: string; planned_at?: string | null; at: string },
): Promise<unknown> {
  return db.query(
    `insert into public.day_reviews (id, user_id, date, validated_at, planned_at, client_updated_at)
     values ($1, auth.uid(), '2026-12-07', '2026-12-07T21:00:00Z', $2, $3)
     on conflict (id) do update set planned_at = excluded.planned_at,
       client_updated_at = excluded.client_updated_at`,
    [values.id ?? R1, values.planned_at ?? null, values.at],
  );
}

describe('review schema', () => {
  test('day reviews are private to their owner', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await upsertReview(db, { at: '2026-12-07T21:00:00Z' });
    await asUser(db, B);
    expect((await db.query('select * from public.day_reviews')).rows).toHaveLength(0);
    const r = await db.query(`update public.day_reviews set planned_at = now()`);
    expect(r.affectedRows).toBe(0);
  });

  test('day reviews keep the newer write', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await upsertReview(db, { planned_at: '2026-12-07T21:05:00Z', at: '2026-12-07T21:05:00Z' });
    await upsertReview(db, { planned_at: '2026-12-07T21:01:00Z', at: '2026-12-07T21:01:00Z' });
    const { rows } = await db.query<{ planned_at: Date }>(
      'select planned_at from public.day_reviews',
    );
    expect(rows[0].planned_at.toISOString()).toBe('2026-12-07T21:05:00.000Z');
  });

  test('a second validation from another device never rewrites the first', async () => {
    const db = await freshDb();
    await asUser(db, A);
    const validate = (at: string, percent: number, planned: string | null) =>
      db.query(
        `insert into public.day_reviews
           (id, user_id, date, validated_at, planned_at, summary, client_updated_at)
         values ($1, auth.uid(), '2026-12-07', $2, $3, $4, $2)
         on conflict (id) do update set validated_at = excluded.validated_at,
           planned_at = excluded.planned_at, summary = excluded.summary,
           client_updated_at = excluded.client_updated_at`,
        [R1, at, planned, JSON.stringify({ percent })],
      );
    await validate('2026-12-07T21:00:00Z', 50, '2026-12-07T21:05:00Z');
    await validate('2026-12-07T21:30:00Z', 90, null);
    const { rows } = await db.query<{
      validated_at: Date;
      planned_at: Date | null;
      summary: { percent: number };
    }>('select validated_at, planned_at, summary from public.day_reviews');
    expect(rows[0].summary.percent).toBe(50);
    expect(rows[0].validated_at.toISOString()).toBe('2026-12-07T21:00:00.000Z');
    expect(rows[0].planned_at?.toISOString()).toBe('2026-12-07T21:05:00.000Z');
  });

  test('one review per day', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await upsertReview(db, { at: '2026-12-07T21:00:00Z' });
    expect(await errorCode(upsertReview(db, { id: R2, at: '2026-12-07T21:02:00Z' }))).toBe('23505');
  });

  test('tasks count their postponements', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await db.query(
      `insert into public.tasks (id, user_id, title, client_updated_at) values ($1, $2, 'Appeler', now())`,
      [T1, A],
    );
    const { rows } = await db.query<{ postponed_count: number }>(
      'select postponed_count from public.tasks',
    );
    expect(rows[0].postponed_count).toBe(0);
    expect(
      await errorCode(
        db.query(
          `update public.tasks set postponed_count = -1, client_updated_at = now() + interval '1 minute'`,
        ),
      ),
    ).toBe('23514');
  });

  test('the reminder cron can read reviews', async () => {
    const db = await freshDb();
    const { rows } = await db.query<{ ok: boolean }>(
      `select has_table_privilege('service_role', 'public.day_reviews', 'select') as ok`,
    );
    expect(rows[0].ok).toBe(true);
  });
});
