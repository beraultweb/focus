import { db } from '../data/db';
import type { SyncBackend } from './backend';
import { toRow } from './mapping';

const BATCH = 100;

/** Sends every queued change to the server, oldest first. Outbox entries are removed only after success. */
export async function pushOutbox(
  backend: SyncBackend,
  userId: string,
): Promise<{ pushed: number }> {
  const entries = await db.outbox.orderBy('seq').toArray();
  if (entries.length === 0) return { pushed: 0 };
  const maxSeq = entries[entries.length - 1].seq!;
  const ids = [...new Set(entries.map((e) => e.rowId))];
  const tasks = (await db.tasks.bulkGet(ids)).filter((t) => t !== undefined);
  for (let i = 0; i < tasks.length; i += BATCH) {
    await backend.upsertTasks(tasks.slice(i, i + BATCH).map((t) => toRow(t, userId)));
  }
  // Entries queued while we were pushing have a higher seq and stay for the next round.
  await db.outbox.where('seq').belowOrEqual(maxSeq).delete();
  return { pushed: tasks.length };
}
