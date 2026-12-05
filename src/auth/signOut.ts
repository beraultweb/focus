import { db } from '../data/db';
import { forgetPushSubscription } from '../push/push';
import { supabase } from './supabase';

export type SignOutResult = 'ok' | 'pending';

/** Restarts the app on a clean slate (replaced in tests). */
export const appReload = { run: () => window.location.reload() };

/**
 * Signs out and wipes this device's copy of the data (it stays on the account). Refused while
 * changes wait in the outbox: they would be lost.
 */
export async function signOut(): Promise<SignOutResult> {
  if ((await db.outbox.count()) > 0) return 'pending';
  // While still signed in: the row can only be deleted by its owner.
  await forgetPushSubscription();
  // 'local': works offline too; other devices stay signed in.
  await supabase.auth.signOut({ scope: 'local' });
  // Deleting the whole database closes it: a pull still running cannot write rows or a cursor
  // back after the wipe. The reload then starts the app on a fresh, empty database.
  await db.delete();
  localStorage.removeItem('focus.lastUserId');
  appReload.run();
  return 'ok';
}
