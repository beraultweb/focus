import type { Reminder, ReminderData, RTask } from './reminders.ts';
import {
  payloadOf,
  runReminders,
  sameSecret,
  type PushPayload,
  type PushResult,
  type PushSender,
  type PushSub,
  type ReminderStore,
} from './run.ts';
import { DEFAULT_SETTINGS } from './settings.ts';
import { zonedInstant } from './time.ts';

const D = '2026-12-07';
const NOW = zonedInstant(D, '10:02', 'Europe/Paris');

const dueTask: RTask = {
  id: 't1',
  title: 'Dossier',
  date: D,
  time: '10:00',
  estimateMin: null,
  deadlineAt: null,
  needsPrep: false,
  isPriority: false,
  status: 'open',
  recurrence: null,
  templateId: null,
  plannedOn: null,
  postponedCount: 0,
  createdAt: '2026-12-01T09:00:00Z',
  deletedAt: null,
};

const sub = (id: string): PushSub => ({
  id,
  endpoint: `https://push/${id}`,
  p256dh: 'k',
  auth: 'a',
});

/** In-memory store: one shared reminder_log, so two runs see each other's claims. */
function fakeStore(
  users: Record<string, { tasks: RTask[]; subs: PushSub[]; focus?: ReminderData['focus'] }>,
  failing = '',
) {
  const log = new Set<string>();
  const deleted: string[] = [];
  const results = new Map<string, string>();
  const store: ReminderStore = {
    async usersWithSubscriptions() {
      return Object.keys(users);
    },
    async loadUser(userId) {
      if (userId === failing) throw new Error('database down');
      const u = users[userId];
      return {
        data: {
          settings: DEFAULT_SETTINGS,
          tasks: u.tasks,
          habits: [],
          routines: [],
          logs: [],
          focus: u.focus ?? null,
        },
        sentKeys: new Set(
          [...log].filter((k) => k.startsWith(`${userId}|`)).map((k) => k.split('|')[1]),
        ),
        subs: u.subs.filter((s) => !deleted.includes(s.id)),
      };
    },
    async claim(userId, r: Reminder) {
      const k = `${userId}|${r.key}`;
      if (log.has(k)) return false;
      log.add(k);
      return true;
    },
    async release(userId, key) {
      log.delete(`${userId}|${key}`);
    },
    async deleteSubscription(id) {
      deleted.push(id);
    },
    async recordResult(userId, key, result) {
      results.set(`${userId}|${key}`, result);
    },
  };
  return { store, log, deleted, results };
}

function fakeSender(result: (s: PushSub) => PushResult = () => ({ outcome: 'ok' })) {
  const sent: Array<{ sub: string; payload: PushPayload }> = [];
  const sender: PushSender = {
    async send(s, payload) {
      const r = result(s);
      if (r.outcome === 'ok') sent.push({ sub: s.id, payload });
      return r;
    },
  };
  return { sender, sent };
}

test('a due reminder is claimed, then sent to every subscription', async () => {
  const { store, log } = fakeStore({ A: { tasks: [dueTask], subs: [sub('s1'), sub('s2')] } });
  const { sender, sent } = fakeSender();
  expect(await runReminders(NOW, store, sender)).toEqual({ sent: 2, gone: 0, errors: 0 });
  expect([...log]).toEqual([`A|task:t1:${D}:b@10:00`]);
  expect(sent.map((s) => s.sub)).toEqual(['s1', 's2']);
  expect(sent[0].payload).toMatchObject({ title: 'Dossier', tag: 't1', url: '/?task=t1' });
  expect(sent[0].payload.body.length).toBeGreaterThan(0);
});

test('a reminder already claimed by another run is not sent again', async () => {
  const { store } = fakeStore({ A: { tasks: [dueTask], subs: [sub('s1')] } });
  const { sender, sent } = fakeSender();
  // Two runs at the same time: both see no key yet, only the first claim succeeds.
  await Promise.all([runReminders(NOW, store, sender), runReminders(NOW, store, sender)]);
  await runReminders(NOW, store, sender);
  expect(sent).toHaveLength(1);
});

test('a gone subscription is deleted', async () => {
  const { store, deleted } = fakeStore({ A: { tasks: [dueTask], subs: [sub('old'), sub('new')] } });
  const { sender, sent } = fakeSender((s) => ({ outcome: s.id === 'old' ? 'gone' : 'ok' }));
  expect(await runReminders(NOW, store, sender)).toEqual({ sent: 1, gone: 1, errors: 0 });
  expect(deleted).toEqual(['old']);
  expect(sent.map((s) => s.sub)).toEqual(['new']);
});

test('what the push service answered is kept with the reminder', async () => {
  const { store, results } = fakeStore({
    A: { tasks: [dueTask], subs: [sub('s1'), sub('s2'), sub('s3')] },
  });
  const { sender } = fakeSender((s) =>
    s.id === 's1'
      ? { outcome: 'ok' }
      : s.id === 's2'
        ? { outcome: 'error', status: 403 }
        : { outcome: 'error', status: 'network' },
  );
  expect(await runReminders(NOW, store, sender)).toEqual({ sent: 1, gone: 0, errors: 2 });
  expect(results.get(`A|task:t1:${D}:b@10:00`)).toBe('ok, error 403, error network');
});

test("one user's error does not stop the others", async () => {
  const { store } = fakeStore(
    { A: { tasks: [dueTask], subs: [sub('a')] }, B: { tasks: [dueTask], subs: [sub('b')] } },
    'A',
  );
  const { sender, sent } = fakeSender();
  expect(await runReminders(NOW, store, sender)).toEqual({ sent: 1, gone: 0, errors: 1 });
  expect(sent.map((s) => s.sub)).toEqual(['b']);
});

test('habits open their sheet, routines open Today', () => {
  const base = {
    key: 'k',
    step: 'h',
    nth: 0,
    at: NOW,
    title: 'Lire',
    situation: 'habit',
    deadline: null,
    body: 'x',
  } as const;
  expect(payloadOf({ ...base, kind: 'habit', targetId: 'h1' }).url).toBe('/?habit=h1');
  expect(payloadOf({ ...base, kind: 'routine', targetId: 'r1' }).url).toBe('/');
});

test('a coach notification opens what it talks about', () => {
  const base = {
    key: 'k',
    step: 'stale',
    nth: 0,
    at: NOW,
    title: 'Rapport',
    situation: 'stale1',
    deadline: null,
    body: 'x',
  } as const;
  expect(payloadOf({ ...base, kind: 'coach', targetId: 't9', link: '/?task=t9' }).url).toBe(
    '/?task=t9',
  );
});

test('a block notification about the block before opens its check sheet', () => {
  const base = {
    key: 'k',
    step: 'b@10:00',
    nth: 0,
    at: NOW,
    title: 'Banque',
    situation: 'blockNext',
    deadline: null,
    body: 'x',
  } as const;
  expect(payloadOf({ ...base, kind: 'task', targetId: 'b', checkId: 'a' }).url).toBe('/?check=a');
  expect(payloadOf({ ...base, kind: 'task', targetId: 'b' }).url).toBe('/?task=b');
});

test('the cron secret must match exactly', () => {
  expect(sameSecret('abc', 'abc')).toBe(true);
  expect(sameSecret('abc', 'abd')).toBe(false);
  expect(sameSecret('abc', 'ab')).toBe(false);
  expect(sameSecret('', '')).toBe(false);
  expect(sameSecret(null, 'abc')).toBe(false);
});

test('focus reminders go out with the focus payload', async () => {
  const focus = {
    session: {
      id: 'f1',
      taskIds: ['t1'],
      plannedMin: 25,
      breakMin: 5,
      startedAt: new Date(NOW.getTime() - 26 * 60_000).toISOString(),
      endsAt: new Date(NOW.getTime() - 60_000).toISOString(),
      pausedAt: null,
      focusS: 0,
      status: 'running' as const,
      outcomeNote: null,
      deletedAt: null,
    },
    taskTitle: 'Dossier',
  };
  const { store, log } = fakeStore({ A: { tasks: [], subs: [sub('s1')], focus } });
  const { sender, sent } = fakeSender();
  expect(await runReminders(NOW, store, sender)).toEqual({ sent: 1, gone: 0, errors: 0 });
  expect([...log][0]).toMatch(/^A\|focus:f1:end:/);
  expect(sent[0].payload).toMatchObject({ title: 'Focus', tag: 'focus', url: '/?focus=1' });
});

test('a review reminder opens the Bilan', () => {
  const r: Reminder = {
    key: `review::${D}:evening`,
    kind: 'review',
    targetId: '',
    step: 'evening',
    nth: 0,
    at: NOW,
    title: 'Bilan du soir',
    situation: 'reviewEvening',
    deadline: null,
    body: 'Deux minutes pour faire le point ?',
  };
  expect(payloadOf(r)).toEqual({
    title: 'Bilan du soir',
    body: 'Deux minutes pour faire le point ?',
    tag: 'review',
    url: '/?review=1',
  });
});

describe('a push the service could not take now (5xx, 429, network)', () => {
  const busy = (): PushResult => ({ outcome: 'error', status: 503 });

  test('is tried again the next minute', async () => {
    const { store, log } = fakeStore({ A: { tasks: [dueTask], subs: [sub('s1')] } });
    let answer = busy;
    const { sender, sent } = fakeSender(() => answer());
    await runReminders(NOW, store, sender);
    expect(log.size).toBe(0);
    answer = () => ({ outcome: 'ok' });
    await runReminders(new Date(NOW.getTime() + 60_000), store, sender);
    expect(sent).toHaveLength(1);
    expect(log.size).toBe(1);
  });

  test('is not tried again when another device got it, or when the error is final', async () => {
    for (const result of [
      (s: PushSub): PushResult => (s.id === 's1' ? { outcome: 'ok' } : busy()),
      (): PushResult => ({ outcome: 'error', status: 403 }),
    ]) {
      const { store, log } = fakeStore({ A: { tasks: [dueTask], subs: [sub('s1'), sub('s2')] } });
      await runReminders(NOW, store, fakeSender(result).sender);
      expect(log.size).toBe(1);
    }
  });

  test('is kept as failed on its last minute', async () => {
    const { store, log, results } = fakeStore({ A: { tasks: [dueTask], subs: [sub('s1')] } });
    // The block started at 10:00; at 10:09 it is the last minute it can still go out.
    await runReminders(zonedInstant(D, '10:09', 'Europe/Paris'), store, fakeSender(busy).sender);
    expect(log.size).toBe(1);
    expect(results.get(`A|task:t1:${D}:b@10:00`)).toBe('error 503');
  });
});
