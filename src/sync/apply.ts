import { db } from '../data/db';
import { fromRow, type TaskRow } from './mapping';

/**
 * Applies server rows to the local database. A row is skipped when the same task has a change
 * waiting in the outbox, or when the local copy was edited more recently (last write wins).
 */
export async function applyRemote(rows: TaskRow[]): Promise<number> {
  let applied = 0;
  await db.transaction('rw', db.tasks, db.outbox, async () => {
    for (const row of rows) {
      if ((await db.outbox.where('rowId').equals(row.id).count()) > 0) continue;
      const local = await db.tasks.get(row.id);
      if (local && Date.parse(local.clientUpdatedAt) > Date.parse(row.client_updated_at)) continue;
      await db.tasks.put(fromRow(row));
      applied++;
    }
  });
  return applied;
}
