import { canEnablePush, isIphone, isStandalone } from './device';
import { fakeDevice } from './fakeDevice';
import { appReload, signOut } from '../auth/signOut';
import { enablePush, pushState, sendTestPush } from './push';
import { notificationFromPush, openFromNotification } from './swHandlers';

const upsert = vi.hoisted(() =>
  vi.fn(async (row: unknown, options: unknown) => ({ error: null, row, options })),
);
const removed = vi.hoisted(() =>
  vi.fn(async (...filter: [string, string]) => ({ error: null, filter })),
);
const invoke = vi.hoisted(() => vi.fn(async () => ({ data: { sent: 1 }, error: null })));
vi.mock('../auth/supabase', () => ({
  isConfigured: true,
  supabase: {
    from: () => ({ upsert, delete: () => ({ eq: removed }) }),
    functions: { invoke },
    auth: { signOut: async () => ({ error: null }) },
  },
}));

beforeEach(() => {
  upsert.mockClear();
  vi.stubEnv(
    'VITE_VAPID_PUBLIC_KEY',
    'BElmGWHZvZoMWiDdAjyc4kxzIUhqLQZNmL5DyQwZ8rUQvZ1PbWYVrxtcD5uBaP0Y9nlz3yGuF1Kf7d4m6xGI2l0',
  );
});

test('only the installed app on an iPhone can enable push', () => {
  fakeDevice({ iphone: false, standalone: false });
  expect([isIphone(), canEnablePush()]).toEqual([false, false]);
  fakeDevice({ iphone: true, standalone: false });
  expect([isIphone(), isStandalone(), canEnablePush()]).toEqual([true, false, false]);
  fakeDevice({ iphone: true, standalone: true });
  expect(canEnablePush()).toBe(true);
});

test('enabling saves the subscription once', async () => {
  const device = fakeDevice({ iphone: true, standalone: true });
  expect(await pushState()).toBe('off');
  expect(await enablePush()).toBe('on');
  expect(await enablePush()).toBe('on');
  expect(device.subscribe).toHaveBeenCalledTimes(1);
  expect(upsert).toHaveBeenCalledWith(
    {
      endpoint: 'https://web.push.apple.com/abc',
      p256dh: 'p256',
      auth: 'auth',
      device_label: 'iPhone',
    },
    { onConflict: 'user_id,endpoint' },
  );
  expect(await pushState()).toBe('on');
});

test('a refused permission is reported as denied', async () => {
  fakeDevice({ iphone: true, standalone: true, answer: 'denied' });
  expect(await enablePush()).toBe('denied');
  expect(await pushState()).toBe('denied');
  expect(upsert).not.toHaveBeenCalled();
});

test('the test notification goes through the push-test function', async () => {
  expect(await sendTestPush()).toBe(true);
  expect(invoke).toHaveBeenCalledWith('push-test');
});

test('a push message becomes a notification that opens the task', async () => {
  const n = notificationFromPush(
    JSON.stringify({ title: 'Dossier', body: "C'est l'heure.", tag: 't1', url: '/?task=t1' }),
  );
  expect(n.title).toBe('Dossier');
  expect(n.options).toMatchObject({
    body: "C'est l'heure.",
    tag: 't1',
    data: { url: '/?task=t1' },
  });
  expect(notificationFromPush('not json').title).toBe('Focus');
  expect(
    notificationFromPush(JSON.stringify({ title: 'x', url: 'https://evil.example' })).options.data,
  ).toEqual({ url: '/' });

  const win = { postMessage: vi.fn(), focus: vi.fn(async () => win) };
  const withWindow = {
    matchAll: vi.fn(async () => [win]),
    openWindow: vi.fn(),
  } as unknown as Clients;
  await openFromNotification(withWindow, '/?task=t1');
  expect(win.postMessage).toHaveBeenCalledWith({ type: 'open', url: '/?task=t1' });
  expect(win.focus).toHaveBeenCalled();

  const empty = { matchAll: vi.fn(async () => []), openWindow: vi.fn() } as unknown as Clients;
  await openFromNotification(empty, '/?task=t1');
  expect(empty.openWindow).toHaveBeenCalledWith('/?task=t1');
});

test('signing out forgets this iPhone: no more reminders for that account', async () => {
  const device = fakeDevice({
    iphone: true,
    standalone: true,
    permission: 'granted',
    subscribed: true,
  });
  vi.spyOn(appReload, 'run').mockImplementation(() => {});
  expect(await signOut()).toBe('ok');
  expect(removed).toHaveBeenCalledWith('endpoint', 'https://web.push.apple.com/abc');
  expect(device.unsubscribe).toHaveBeenCalled();
  expect(await pushState()).toBe('off');
});

test('a server without the reminders tables counts as not set up', async () => {
  fakeDevice({ iphone: true, standalone: true });
  upsert.mockResolvedValueOnce({ error: { code: 'PGRST205' }, row: null, options: null } as never);
  expect(await enablePush()).toBe('unconfigured');
});
