import { db } from '../data/db';
import type { SyncedTable } from '../data/types';
import { TABLES, type Row } from './tables';

/**
 * Applies server rows to the local database. A row is skipped when the same row has a change
 * waiting in the outbox, when the local copy was edited more recently (last write wins), or when
 * the local copy already is this exact server version.
 */
export async function applyRemote(table: SyncedTable, rows: Row[]): Promise<number> {
  const spec = TABLES[table];
  const local = spec.local();
  let applied = 0;
  await db.transaction('rw', local, db.outbox, async () => {
    for (const row of rows) {
      if ((await db.outbox.where('rowId').equals(row.id).count()) > 0) continue;
      const mine = await local.get(row.id);
      if (mine) {
        if (row.updated_at && mine.updatedAt === row.updated_at) continue;
        if (Date.parse(mine.clientUpdatedAt) > Date.parse(row.client_updated_at)) continue;
      }
      await local.put(spec.fromRow(row));
      applied++;
    }
  });
  return applied;
}
