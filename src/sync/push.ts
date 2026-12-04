import { db } from '../data/db';
import type { Task } from '../data/types';
import { PermanentSyncError, type SyncBackend } from './backend';
import { toRow } from './mapping';

const BATCH = 100;
const REJECTED = 'rejectedCount';

/** How many local changes the server refused for good (shown to the user, never retried). */
export async function rejectedCount(): Promise<number> {
  return Number((await db.meta.get(REJECTED))?.value ?? 0);
}

/** Sends a batch; if the server refuses it, sends rows one by one and sets aside the refused ones. */
async function sendBatch(backend: SyncBackend, tasks: Task[], userId: string): Promise<number> {
  try {
    await backend.upsertTasks(tasks.map((t) => toRow(t, userId)));
    return 0;
  } catch (e) {
    if (!(e instanceof PermanentSyncError)) throw e;
  }
  let rejected = 0;
  for (const t of tasks) {
    try {
      await backend.upsertTasks([toRow(t, userId)]);
    } catch (e) {
      if (!(e instanceof PermanentSyncError)) throw e;
      rejected++;
    }
  }
  return rejected;
}

/**
 * Sends every queued change to the server, oldest first. Outbox entries are removed only after
 * the server answered: a network error keeps them all, a refused row is counted and dropped so it
 * cannot block the rest of the queue.
 */
export async function pushOutbox(
  backend: SyncBackend,
  userId: string,
): Promise<{ pushed: number }> {
  const entries = await db.outbox.orderBy('seq').toArray();
  if (entries.length === 0) return { pushed: 0 };
  const maxSeq = entries[entries.length - 1].seq!;
  const ids = [...new Set(entries.map((e) => e.rowId))];
  const tasks = (await db.tasks.bulkGet(ids)).filter((t) => t !== undefined);
  let rejected = 0;
  for (let i = 0; i < tasks.length; i += BATCH) {
    rejected += await sendBatch(backend, tasks.slice(i, i + BATCH), userId);
  }
  // Entries queued while we were pushing have a higher seq and stay for the next round.
  await db.outbox.where('seq').belowOrEqual(maxSeq).delete();
  if (rejected > 0)
    await db.meta.put({ key: REJECTED, value: String((await rejectedCount()) + rejected) });
  return { pushed: tasks.length - rejected };
}
