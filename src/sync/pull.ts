import { db } from '../data/db';
import type { SyncedTable } from '../data/types';
import { PAGE_SIZE, type SyncBackend } from './backend';
import { applyRemote } from './apply';
import { TABLE_ORDER } from './tables';

/** Re-read this far before the cursor: a transaction that commits late keeps an older updated_at. */
const OVERLAP_MS = 5_000;

const cursorKey = (table: SyncedTable) => `lastPulledAt:${table}`;

async function pullTable(backend: SyncBackend, table: SyncedTable): Promise<number> {
  let applied = 0;
  for (;;) {
    const cursor = (await db.meta.get(cursorKey(table)))?.value ?? null;
    const since = cursor ? new Date(Date.parse(cursor) - OVERLAP_MS).toISOString() : null;
    const rows = await backend.fetchSince(table, since);
    if (rows.length === 0) break;
    applied += await applyRemote(table, rows);
    const last = rows[rows.length - 1].updated_at;
    if (last && (!cursor || last > cursor))
      await db.meta.put({ key: cursorKey(table), value: last });
    // A full page means there may be more; stop when the cursor no longer moves.
    if (rows.length < PAGE_SIZE || !last || (cursor !== null && last <= cursor)) break;
  }
  return applied;
}

/** Fetches rows changed on the server since the last pull, table by table, and applies them. */
export async function pullChanges(backend: SyncBackend): Promise<{ applied: number }> {
  let applied = 0;
  for (const table of TABLE_ORDER) applied += await pullTable(backend, table);
  return { applied };
}
