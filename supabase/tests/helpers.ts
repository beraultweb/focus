import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { inject } from 'vitest';

export const A = '00000000-0000-4000-8000-00000000000a';
export const B = '00000000-0000-4000-8000-00000000000b';

let template: Blob | undefined;

/** A new, empty database, restored from the snapshot `pglite-template.ts` made for this run. */
function blankDb(): PGlite {
  template ??= new Blob([readFileSync(inject('pgliteTemplate'))]);
  return new PGlite({ loadDataDir: template });
}

/**
 * A database with the Supabase stand-ins, the migrations and the users A and B. With `before`,
 * only the migrations older than that file run, to test a migration on rows that were already
 * there. Files ending in `_cron.sql` are skipped: PGlite has neither pg_cron nor pg_net (they
 * only exist online).
 */
export async function migratedDb(before?: string): Promise<PGlite> {
  const db = blankDb();
  await db.exec(readFileSync('supabase/tests/supabase-shim.sql', 'utf8'));
  for (const f of readdirSync('supabase/migrations').sort()) {
    if (f.endsWith('_cron.sql') || (before && f >= before)) continue;
    await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  }
  await db.exec(`insert into auth.users (id) values ('${A}'), ('${B}')`);
  return db;
}

/** A blank database with every migration applied. */
export function freshDb(): Promise<PGlite> {
  return migratedDb();
}

/** Acts as a signed-in user: role authenticated, auth.uid() = user. */
export async function asUser(db: PGlite, user: string): Promise<void> {
  await db.exec(
    `set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`,
  );
}
