import { TABLES } from '../sync/tables';
import { db, localWrites } from './db';
import type { Synced, SyncedTable } from './types';

/** Writes a row locally and queues it for sync, in one transaction. */
export async function saveRow(table: SyncedTable, row: Synced): Promise<void> {
  const local = TABLES[table].local();
  await db.transaction('rw', local, db.outbox, async () => {
    await local.put(row);
    await db.outbox.add({ table, rowId: row.id, queuedAt: row.clientUpdatedAt });
  });
  localWrites.dispatchEvent(new Event('write'));
}

/**
 * Applies a change to a stored row, stamps the device time, and queues it. A change that
 * changes nothing writes nothing: a new stamp could win over a newer write from another device.
 */
export async function patchRow<T extends Synced>(
  table: SyncedTable,
  id: string,
  change: (row: T) => Partial<T>,
): Promise<void> {
  const row = (await TABLES[table].local().get(id)) as T | undefined;
  if (!row) return;
  const patch = change(row);
  const same = (k: string) =>
    JSON.stringify((patch as Record<string, unknown>)[k]) ===
    JSON.stringify((row as Record<string, unknown>)[k]);
  if (Object.keys(patch).every(same)) return;
  await saveRow(table, { ...row, ...patch, clientUpdatedAt: new Date().toISOString() });
}
