import { db } from '../data/db';
import { supabase } from './supabase';

export type SignOutResult = 'ok' | 'pending';

/**
 * Signs out and wipes this device's copy of the data (it stays on the account). Refused while
 * changes wait in the outbox: they would be lost.
 */
export async function signOut(): Promise<SignOutResult> {
  if ((await db.outbox.count()) > 0) return 'pending';
  // 'local': works offline too; other devices stay signed in.
  await supabase.auth.signOut({ scope: 'local' });
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });
  localStorage.removeItem('focus.lastUserId');
  return 'ok';
}
