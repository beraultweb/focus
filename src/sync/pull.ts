import { db } from '../data/db';
import type { SyncedTable } from '../data/types';
import { PAGE_SIZE, type SyncBackend } from './backend';
import { applyRemote } from './apply';
import { TABLE_ORDER } from './tables';

/** Re-read this far before the cursor: a transaction that commits late keeps an older updated_at. */
const OVERLAP_MS = 5_000;

const cursorKey = (table: SyncedTable) => `lastPulledAt:${table}`;

async function pullTable(backend: SyncBackend, table: SyncedTable): Promise<number> {
  const cursor = (await db.meta.get(cursorKey(table)))?.value ?? null;
  let since = cursor ? new Date(Date.parse(cursor) - OVERLAP_MS).toISOString() : null;
  let afterId: string | undefined;
  let newest = cursor;
  let applied = 0;
  for (;;) {
    // Pages continue after the last (updated_at, id) seen: many rows changed in the same
    // instant can never make the pull loop on the same page.
    const rows =
      afterId === undefined
        ? await backend.fetchSince(table, since)
        : await backend.fetchSince(table, since, afterId);
    if (rows.length === 0) break;
    applied += await applyRemote(table, rows);
    const last = rows[rows.length - 1];
    if (last.updated_at && (!newest || last.updated_at > newest)) {
      newest = last.updated_at;
      await db.meta.put({ key: cursorKey(table), value: newest });
    }
    if (rows.length < PAGE_SIZE || !last.updated_at) break;
    since = last.updated_at;
    afterId = last.id;
  }
  return applied;
}

/** Fetches rows changed on the server since the last pull, table by table, and applies them. */
export async function pullChanges(backend: SyncBackend): Promise<{ applied: number }> {
  let applied = 0;
  for (const table of TABLE_ORDER) applied += await pullTable(backend, table);
  return { applied };
}
