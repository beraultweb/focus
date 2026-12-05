import { db } from '../data/db';
import { notifyPriorityLimit } from '../data/priorityEvents';
import { patchRow } from '../data/write';
import type { Synced, SyncedTable, Task } from '../data/types';
import { PermanentSyncError, type SyncBackend } from './backend';
import { TABLES, TABLE_ORDER } from './tables';

const BATCH = 100;
const REJECTED = 'rejectedCount';

/** How many local changes the server refused for good (shown to the user, never retried). */
export async function rejectedCount(): Promise<number> {
  return Number((await db.meta.get(REJECTED))?.value ?? 0);
}

/** Sends a batch; if the server refuses it, sends rows one by one and sets aside the refused ones. */
async function sendBatch(
  backend: SyncBackend,
  table: SyncedTable,
  rows: Synced[],
  userId: string,
): Promise<number> {
  const toRow = (r: Synced) => TABLES[table].toRow(r, userId);
  try {
    await backend.upsert(table, rows.map(toRow));
    return 0;
  } catch (e) {
    if (!(e instanceof PermanentSyncError)) throw e;
  }
  let rejected = 0;
  for (const r of rows) {
    try {
      await backend.upsert(table, [toRow(r)]);
    } catch (e) {
      if (!(e instanceof PermanentSyncError)) throw e;
      if (await unstarRefusedPriority(table, r, e)) continue;
      rejected++;
    }
  }
  return rejected;
}

/**
 * A fourth priority of a day refused by the server (another device had already filled the day):
 * the task loses its star here, the coach says why, and the task is queued again without it.
 * Otherwise every later edit of the task would be refused too, and the task would stay on this
 * device only.
 */
async function unstarRefusedPriority(
  table: SyncedTable,
  row: Synced,
  e: PermanentSyncError,
): Promise<boolean> {
  if (table !== 'tasks' || !(row as Task).isPriority || !/priorit/i.test(e.message)) return false;
  await patchRow<Task>('tasks', row.id, () => ({ isPriority: false }));
  notifyPriorityLimit();
  return true;
}

/**
 * Sends every queued change to the server, table by table (parents first). Outbox entries are
 * removed only after the server answered: a network error keeps them all, a refused row is
 * counted and dropped so it cannot block the rest of the queue.
 */
export async function pushOutbox(
  backend: SyncBackend,
  userId: string,
): Promise<{ pushed: number }> {
  const entries = await db.outbox.orderBy('seq').toArray();
  if (entries.length === 0) return { pushed: 0 };
  const maxSeq = entries[entries.length - 1].seq!;
  let pushed = 0;
  let rejected = 0;
  for (const table of TABLE_ORDER) {
    const ids = [...new Set(entries.filter((e) => e.table === table).map((e) => e.rowId))];
    if (ids.length === 0) continue;
    const rows = (await TABLES[table].local().bulkGet(ids)).filter((r) => r !== undefined);
    for (let i = 0; i < rows.length; i += BATCH) {
      const refused = await sendBatch(backend, table, rows.slice(i, i + BATCH), userId);
      rejected += refused;
      pushed += Math.min(BATCH, rows.length - i) - refused;
    }
  }
  // Entries queued while we were pushing have a higher seq and stay for the next round.
  await db.outbox.where('seq').belowOrEqual(maxSeq).delete();
  if (rejected > 0)
    await db.meta.put({ key: REJECTED, value: String((await rejectedCount()) + rejected) });
  return { pushed };
}
