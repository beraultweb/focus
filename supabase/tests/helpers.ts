import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

export const A = '00000000-0000-4000-8000-00000000000a';
export const B = '00000000-0000-4000-8000-00000000000b';

/**
 * A blank database with the Supabase stand-ins and every migration applied. Files ending in
 * `_cron.sql` are skipped: PGlite has neither pg_cron nor pg_net (they only exist online).
 */
export async function freshDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(readFileSync('supabase/tests/supabase-shim.sql', 'utf8'));
  for (const f of readdirSync('supabase/migrations').sort()) {
    if (f.endsWith('_cron.sql')) continue;
    await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  }
  await db.exec(`insert into auth.users (id) values ('${A}'), ('${B}')`);
  return db;
}

/** Acts as a signed-in user: role authenticated, auth.uid() = user. */
export async function asUser(db: PGlite, user: string): Promise<void> {
  await db.exec(
    `set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`,
  );
}
