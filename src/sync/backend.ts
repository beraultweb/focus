import type { SupabaseClient } from '@supabase/supabase-js';
import type { TaskRow } from './mapping';

/** What the sync engine needs from the server. Supabase in the app, an in-memory fake in tests. */
export interface SyncBackend {
  /** Upserts rows. Throws PermanentSyncError when the server refuses the data, Error otherwise. */
  upsertTasks(rows: TaskRow[]): Promise<void>;
  /** Rows with updated_at >= since (all rows when null), oldest first, at most PAGE_SIZE. */
  fetchTasksSince(since: string | null): Promise<TaskRow[]>;
  /** Calls onRow for every insert/update made on another device. Returns an unsubscribe. */
  subscribeTasks(userId: string, onRow: (row: TaskRow) => void): () => void;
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
    async upsertTasks(rows) {
      const { error } = await client.from('tasks').upsert(rows, { onConflict: 'id' });
      if (error) {
        throw isPermanentCode(error.code)
          ? new PermanentSyncError(error.message)
          : new Error(error.message);
      }
    },
    async fetchTasksSince(since) {
      let q = client
        .from('tasks')
        .select('*')
        .order('updated_at', { ascending: true })
        .limit(PAGE_SIZE);
      if (since) q = q.gte('updated_at', since);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data ?? []) as TaskRow[];
    },
    subscribeTasks(userId, onRow) {
      const channel = client
        .channel(`tasks:${userId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'tasks', filter: `user_id=eq.${userId}` },
          (payload) => {
            if (payload.new && 'id' in payload.new) onRow(payload.new as TaskRow);
          },
        )
        .subscribe();
      return () => {
        void client.removeChannel(channel);
      };
    },
  };
}
