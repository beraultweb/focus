// One run of send-reminders: for every user with a subscription, claim each due reminder in
// reminder_log, then push it. Pure orchestration: storage and sending are passed in.
import { dueFocusReminders } from './focusReminders.ts';
import { dueReminders, type Reminder, type ReminderData } from './reminders.ts';

export interface PushSub {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** What the service worker receives (src/push/swHandlers.ts). */
export interface PushPayload {
  title: string;
  body: string;
  tag: string;
  url: string;
}

export interface ReminderStore {
  usersWithSubscriptions(): Promise<string[]>;
  loadUser(
    userId: string,
    now: Date,
  ): Promise<{ data: ReminderData; sentKeys: Set<string>; subs: PushSub[] }>;
  /** Writes the reminder in reminder_log; false when another run already did (unique key). */
  claim(userId: string, r: Reminder): Promise<boolean>;
  deleteSubscription(id: string): Promise<void>;
  /** Keeps what the push services answered for this reminder (e.g. « ok, error 403 »). */
  recordResult(userId: string, key: string, result: string): Promise<void>;
}

/** What a push service answered: on error, its HTTP status (or « network » if unreachable). */
export interface PushResult {
  outcome: 'ok' | 'gone' | 'error';
  status?: number | 'network';
}

export interface PushSender {
  send(sub: PushSub, payload: PushPayload): Promise<PushResult>;
}

export function payloadOf(r: Reminder): PushPayload {
  if (r.kind === 'focus') return { title: r.title, body: r.body, tag: 'focus', url: '/?focus=1' };
  if (r.kind === 'review') {
    return { title: 'Bilan du soir', body: r.body, tag: 'review', url: '/?review=1' };
  }
  const url = r.link
    ? r.link
    : r.checkId
      ? `/?check=${r.checkId}`
      : r.kind === 'task'
        ? `/?task=${r.targetId}`
        : r.kind === 'habit'
          ? `/?habit=${r.targetId}`
          : '/';
  return { title: r.title, body: r.body, tag: r.targetId, url };
}

/**
 * Claims before sending, so a reminder goes out at most once even when two runs overlap.
 * A failed push is not retried (the next step will come anyway).
 */
export async function runReminders(
  now: Date,
  store: ReminderStore,
  sender: PushSender,
): Promise<{ sent: number; gone: number; errors: number }> {
  const result = { sent: 0, gone: 0, errors: 0 };
  for (const userId of await store.usersWithSubscriptions()) {
    try {
      const { data, sentKeys, subs } = await store.loadUser(userId, now);
      let live = subs;
      const due = [
        ...dueFocusReminders(now, data.focus ?? null, sentKeys),
        ...dueReminders(now, data, sentKeys),
      ];
      for (const r of due) {
        if (!live.length) break;
        if (!(await store.claim(userId, r))) continue;
        const payload = payloadOf(r);
        const answers: string[] = [];
        for (const sub of live) {
          const { outcome, status } = await sender.send(sub, payload);
          answers.push(outcome === 'error' ? `error ${status ?? '?'}` : outcome);
          if (outcome === 'ok') result.sent++;
          else if (outcome === 'error') result.errors++;
          else {
            result.gone++;
            await store.deleteSubscription(sub.id);
            live = live.filter((s) => s.id !== sub.id);
          }
        }
        await store.recordResult(userId, r.key, answers.join(', '));
      }
    } catch (e) {
      result.errors++;
      console.error(`send-reminders: user skipped (${e instanceof Error ? e.message : 'error'})`);
    }
  }
  return result;
}

/** Compares the cron secret without stopping at the first different character. */
export function sameSecret(given: string | null, expected: string | null | undefined): boolean {
  if (!given || !expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
