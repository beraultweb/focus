// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite';
import { A, B, asUser, freshDb } from './helpers';

const F1 = '60000000-0000-4000-8000-000000000001';
const T1 = '70000000-0000-4000-8000-000000000001';
const S1 = '50000000-0000-4000-8000-000000000001';

const errorCode = async (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: { code?: string }) => e.code,
  );

async function upsertSession(
  db: PGlite,
  values: Partial<Record<string, unknown>> & { at: string },
): Promise<unknown> {
  const v = {
    id: F1,
    task_ids: `{${T1}}`,
    planned_min: 25,
    break_min: 5,
    status: 'running',
    ...values,
  };
  return db.query(
    `insert into public.focus_sessions
       (id, user_id, task_ids, planned_min, break_min, started_at, ends_at, status, client_updated_at)
     values ($1, auth.uid(), $2, $3, $4, '2026-12-07T10:00:00Z', '2026-12-07T10:25:00Z', $5, $6)
     on conflict (id) do update set status = excluded.status,
       client_updated_at = excluded.client_updated_at`,
    [v.id, v.task_ids, v.planned_min, v.break_min, v.status, v.at],
  );
}

describe('focus schema', () => {
  test('focus sessions are private to their owner', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await upsertSession(db, { at: '2026-12-07T10:00:00Z' });
    await asUser(db, B);
    expect((await db.query('select * from public.focus_sessions')).rows).toHaveLength(0);
    const r = await db.query(`update public.focus_sessions set status = 'stopped'`);
    expect(r.affectedRows).toBe(0);
  });

  test('focus sessions keep the newer write', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await upsertSession(db, { status: 'paused', at: '2026-12-07T10:05:00Z' });
    await upsertSession(db, { status: 'stopped', at: '2026-12-07T10:01:00Z' });
    const { rows } = await db.query<{ status: string }>('select status from public.focus_sessions');
    expect(rows[0].status).toBe('paused');
  });

  test('focus session values are checked', async () => {
    const db = await freshDb();
    await asUser(db, A);
    const at = '2026-12-07T10:00:00Z';
    for (const bad of [
      { planned_min: 4 },
      { planned_min: 181 },
      { break_min: 31 },
      { status: 'over' },
      { task_ids: '{}' },
    ]) {
      expect(await errorCode(upsertSession(db, { ...bad, at }))).toBe('23514');
    }
  });

  test('settings get the focus defaults', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await db.query(
      `insert into public.settings (id, user_id, client_updated_at) values ($1, $2, now())`,
      [S1, A],
    );
    const { rows } = await db.query<Record<string, unknown>>(
      `select blocked_sites, ios_shortcut_name, custom_focus_min, custom_break_min
         from public.settings`,
    );
    expect(rows[0]).toEqual({
      blocked_sites: [
        'youtube.com',
        'instagram.com',
        'tiktok.com',
        'x.com',
        'twitter.com',
        'reddit.com',
        'facebook.com',
        'netflix.com',
        'twitch.tv',
      ],
      ios_shortcut_name: 'Focus',
      custom_focus_min: 40,
      custom_break_min: 8,
    });
  });

  test('extension tokens are private, unique, and readable by the service role', async () => {
    const db = await freshDb();
    await asUser(db, A);
    await db.query(`insert into public.extension_tokens (token_hash, label) values ('h1', 'Mac')`);
    expect(
      await errorCode(
        db.query(`insert into public.extension_tokens (token_hash, label) values ('h1', 'PC')`),
      ),
    ).toBe('23505');
    const renamed = await db.query(`update public.extension_tokens set label = 'Autre'`).then(
      (r) => r.affectedRows ?? 0,
      () => 0,
    );
    expect(renamed).toBe(0);
    await asUser(db, B);
    expect((await db.query('select * from public.extension_tokens')).rows).toHaveLength(0);

    await db.exec('reset role; set role service_role');
    const { rows } = await db.query<{ user_id: string }>(
      `select user_id from public.extension_tokens where token_hash = 'h1'`,
    );
    expect(rows[0].user_id).toBe(A);
    const seen = await db.query(
      `update public.extension_tokens set last_seen_at = now() where token_hash = 'h1'`,
    );
    expect(seen.affectedRows).toBe(1);
    // The status function also reads the session and the settings.
    expect((await db.query('select * from public.focus_sessions')).rows).toHaveLength(0);
  });
});
