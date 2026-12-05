import { db } from '../data/db';
import type { SyncedTable } from '../data/types';
import { TABLES, type Row } from './tables';

/**
 * Applies server rows to the local database, with the server's rule: the latest edit wins.
 * A row is skipped when the local copy already is this server version, when the local copy was
 * edited more recently, or when a local change waiting in the outbox is at least as recent.
 * A waiting local change that is older would lose on the server anyway, so the newer server
 * row replaces it here too (e.g. an occurrence generated here, already checked elsewhere).
 */
export async function applyRemote(table: SyncedTable, rows: Row[]): Promise<number> {
  const spec = TABLES[table];
  const local = spec.local();
  let applied = 0;
  await db.transaction('rw', local, db.outbox, async () => {
    for (const row of rows) {
      const mine = await local.get(row.id);
      if (mine) {
        if (row.updated_at && mine.updatedAt === row.updated_at) continue;
        const localAt = Date.parse(mine.clientUpdatedAt);
        const remoteAt = Date.parse(row.client_updated_at);
        if (localAt > remoteAt) continue;
        const pending = (await db.outbox.where('rowId').equals(row.id).count()) > 0;
        if (pending && localAt >= remoteAt) continue;
      }
      await local.put(spec.fromRow(row));
      applied++;
    }
  });
  return applied;
}
