import { db } from '../data/db';
import { PAGE_SIZE, type SyncBackend } from './backend';
import { applyRemote } from './apply';

const KEY = 'lastPulledAt';

/** Fetches rows changed on the server since the last pull and applies them locally. */
export async function pullChanges(backend: SyncBackend): Promise<{ applied: number }> {
  let applied = 0;
  for (;;) {
    const since = (await db.meta.get(KEY))?.value ?? null;
    const rows = await backend.fetchTasksSince(since);
    if (rows.length === 0) break;
    applied += await applyRemote(rows);
    const last = rows[rows.length - 1].updated_at;
    if (last) await db.meta.put({ key: KEY, value: last });
    // >= since means the last row comes back each time: stop when nothing new arrived.
    if (rows.length < PAGE_SIZE || last === since) break;
  }
  return { applied };
}
