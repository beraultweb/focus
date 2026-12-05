import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../data/db';

/** Rows waiting to be sent: a task changed three times offline counts once. */
export async function pendingRows(): Promise<number> {
  const entries = await db.outbox.toArray();
  return new Set(entries.map((e) => `${e.table}:${e.rowId}`)).size;
}

export function useSyncStatus(): { online: boolean; pending: number; rejected: number } {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  const pending = useLiveQuery(() => pendingRows(), []) ?? 0;
  const rejected =
    useLiveQuery(async () => Number((await db.meta.get('rejectedCount'))?.value ?? 0), []) ?? 0;
  return { online, pending, rejected };
}
