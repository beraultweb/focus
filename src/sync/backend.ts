import type { SupabaseClient } from '@supabase/supabase-js';
import type { SyncedTable } from '../data/types';
import { TABLE_ORDER, type Row } from './tables';

export type { Row };

/** What the sync engine needs from the server. Supabase in the app, an in-memory fake in tests. */
export interface SyncBackend {
  /** Upserts rows. Throws PermanentSyncError when the server refuses the data, Error otherwise. */
  upsert(table: SyncedTable, rows: Row[]): Promise<void>;
  /** Rows with updated_at >= since (all rows when null), oldest first, at most PAGE_SIZE. */
  /**
   * One page of rows ordered by (updated_at, id). With `afterId`, the page continues after the
   * row (since, afterId); without it, it starts at `since` included.
   */
  fetchSince(table: SyncedTable, since: string | null, afterId?: string): Promise<Row[]>;
  /** Calls onRow for every insert/update made on another device. Returns an unsubscribe. */
  subscribe(userId: string, onRow: (table: SyncedTable, row: Row) => void): () => void;
}

export const PAGE_SIZE = 1000;

/** The server refused the data itself: retrying the same rows will never succeed. */
export class PermanentSyncError extends Error {}

/**
 * Postgres error classes that retrying cannot fix: 22 (invalid data), 23 (constraint violation)
 * and 42501 (refused by row level security). Anything else (network, expired token) is retried.
 */
export function isPermanentCode(code: string | undefined): boolean {
  if (!code) return false;
  return code.startsWith('22') || code.startsWith('23') || code === '42501';
}

export function supabaseBackend(client: SupabaseClient): SyncBackend {
  return {
    async upsert(table, rows) {
      const { error } = await client.from(table).upsert(rows, { onConflict: 'id' });
      if (error) {
        throw isPermanentCode(error.code)
          ? new PermanentSyncError(error.message)
          : new Error(error.message);
      }
    },
    async fetchSince(table, since, afterId) {
      let q = client
        .from(table)
        .select('*')
        .order('updated_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(PAGE_SIZE);
      if (since && afterId !== undefined)
        q = q.or(`updated_at.gt."${since}",and(updated_at.eq."${since}",id.gt.${afterId})`);
      else if (since) q = q.gte('updated_at', since);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data ?? []) as Row[];
    },
    subscribe(userId, onRow) {
      let channel = client.channel(`sync:${userId}`);
      for (const table of TABLE_ORDER) {
        channel = channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table, filter: `user_id=eq.${userId}` },
          (payload) => {
            if (payload.new && 'id' in payload.new) onRow(table, payload.new as Row);
          },
        );
      }
      channel.subscribe();
      return () => {
        void client.removeChannel(channel);
      };
    },
  };
}
