import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../data/db';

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
  const pending = useLiveQuery(() => db.outbox.count(), []) ?? 0;
  const rejected =
    useLiveQuery(async () => Number((await db.meta.get('rejectedCount'))?.value ?? 0), []) ?? 0;
  return { online, pending, rejected };
}
