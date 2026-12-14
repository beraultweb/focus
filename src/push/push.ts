import { isConfigured, supabase } from '../auth/supabase';
import { canEnablePush } from './device';

export type PushState = 'unsupported' | 'off' | 'denied' | 'on';

/** base64url → bytes, for pushManager.subscribe. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function subscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

/** The server has no reminders yet: no public key in the build, or the phase 3 tables missing. */
class NotSetUp extends Error {}
const MISSING_TABLE = ['PGRST205', '42P01'];

async function save(sub: PushSubscription): Promise<void> {
  const json = sub.toJSON();
  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      endpoint: json.endpoint,
      p256dh: json.keys?.p256dh,
      auth: json.keys?.auth,
      device_label: 'iPhone',
    },
    { onConflict: 'user_id,endpoint' },
  );
  if (error && MISSING_TABLE.includes(error.code)) throw new NotSetUp();
  if (error) throw error;
}

/**
 * Whether any device of the account gets the reminders (a subscription on the server): false
 * when none does, null when the server cannot be asked (offline, not set up).
 */
export async function accountHasPush(): Promise<boolean | null> {
  if (!isConfigured) return null;
  try {
    const { count, error } = await supabase
      .from('push_subscriptions')
      .select('id', { count: 'exact', head: true });
    return error || count === null ? null : count > 0;
  } catch {
    return null;
  }
}

export async function pushState(): Promise<PushState> {
  if (!canEnablePush()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'off';
  return (await subscription()) ? 'on' : 'off';
}

/** Asks iOS for permission (call it from a tap), subscribes and saves the subscription online. */
export type EnableResult = 'on' | 'denied' | 'unconfigured' | 'error';

export async function enablePush(): Promise<EnableResult> {
  try {
    const key = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
    if (!key) return 'unconfigured';
    const permission = await Notification.requestPermission();
    if (permission === 'denied') return 'denied';
    if (permission !== 'granted') return 'error';
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(key),
      }));
    try {
      await save(sub);
    } catch (e) {
      // Not saved online, no reminder would arrive: the iPhone must not look subscribed.
      await sub.unsubscribe().catch(() => {});
      throw e;
    }
    return 'on';
  } catch (e) {
    if (e instanceof NotSetUp) return 'unconfigured';
    return 'error';
  }
}

/** At start: re-saves an existing subscription, in case the server lost or replaced it. */
export async function refreshPushSubscription(): Promise<void> {
  try {
    if (!canEnablePush() || Notification.permission !== 'granted') return;
    const sub = await subscription();
    if (sub) await save(sub);
  } catch {
    // Offline: the next start will try again.
  }
}

export async function sendTestPush(): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('push-test');
  return !error && Number((data as { sent?: number } | null)?.sent) > 0;
}

/**
 * On sign-out: this iPhone stops receiving the account's reminders. Best effort (offline, the
 * server drops the subscription later when Apple reports it gone).
 */
export async function forgetPushSubscription(): Promise<void> {
  try {
    if (!('serviceWorker' in navigator)) return;
    const sub = await subscription();
    if (!sub) return;
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  } catch {
    // Sign-out goes on.
  }
}
