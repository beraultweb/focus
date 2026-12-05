// What the service worker does with a push (src/sw.ts). Kept apart so it can be tested.

const ICON = '/pwa-192x192.png';

/** The payload sent by send-reminders (supabase/functions/_shared/run.ts → PushPayload). */
export function notificationFromPush(data: unknown): {
  title: string;
  options: NotificationOptions;
} {
  try {
    const p = (typeof data === 'string' ? JSON.parse(data) : data) as Record<string, unknown>;
    if (p && typeof p.title === 'string') {
      const url = typeof p.url === 'string' && p.url.startsWith('/') ? p.url : '/';
      return {
        title: p.title,
        options: {
          body: typeof p.body === 'string' ? p.body : '',
          tag: typeof p.tag === 'string' ? p.tag : undefined,
          data: { url },
          icon: ICON,
        },
      };
    }
  } catch {
    // Not JSON: fall through to a plain notification.
  }
  return { title: 'Focus', options: { body: 'Ouvre Focus.', data: { url: '/' }, icon: ICON } };
}

/** A tap on a notification: brings the open app forward on the task, or opens it there. */
export async function openFromNotification(clients: Clients, url: string): Promise<void> {
  const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
  const win = windows[0] as WindowClient | undefined;
  if (win) {
    win.postMessage({ type: 'open', url });
    await win.focus();
    return;
  }
  await clients.openWindow(url);
}
