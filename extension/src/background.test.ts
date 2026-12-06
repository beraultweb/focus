// The service worker against a small stand-in for the chrome APIs it uses.
import type { FocusStatusBody } from '../../supabase/functions/_shared/focusStatus.ts';

type Listener = (...args: unknown[]) => unknown;

function fakeChrome(initial: Record<string, unknown>, hostAccess: boolean) {
  const store: Record<string, unknown> = { ...initial };
  let rules: chrome.declarativeNetRequest.Rule[] = [
    {
      id: 1,
      priority: 1,
      action: { type: 'block' },
      condition: { requestDomains: ['youtube.com'] },
    },
  ] as chrome.declarativeNetRequest.Rule[];
  const listeners: Record<string, Listener[]> = {};
  const on = (name: string) => ({
    addListener: (fn: Listener) => (listeners[name] ??= []).push(fn),
  });
  const api = {
    runtime: {
      getURL: (p: string) => `chrome-extension://abc/${p}`,
      onInstalled: on('installed'),
      onStartup: on('startup'),
      onMessage: on('message'),
    },
    storage: {
      local: {
        get: async (keys: string[]) =>
          Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]])),
        set: async (v: Record<string, unknown>) => void Object.assign(store, v),
        remove: async (keys: string[]) => keys.forEach((k) => delete store[k]),
      },
    },
    declarativeNetRequest: {
      getDynamicRules: async () => rules,
      updateDynamicRules: vi.fn(
        async (u: { removeRuleIds?: number[]; addRules?: chrome.declarativeNetRequest.Rule[] }) => {
          if (u.addRules?.some((r) => r.condition.requestDomains?.includes('broken.com'))) {
            throw new Error('Invalid rule');
          }
          rules = rules.filter((r) => !u.removeRuleIds?.includes(r.id)).concat(u.addRules ?? []);
        },
      ),
    },
    alarms: { create: vi.fn(async () => {}), clear: vi.fn(async () => true), onAlarm: on('alarm') },
    permissions: { contains: vi.fn(async () => hostAccess) },
  };
  return {
    api,
    store,
    rules: () => rules,
    fire: (name: string, ...args: unknown[]) => listeners[name]?.forEach((f) => f(...args)),
  };
}

const ENDED: FocusStatusBody = {
  phase: 'focus',
  phaseEndsAt: '2020-01-01T09:00:00Z',
  sessionId: 'f1',
  taskTitle: 'Dossier',
  blockedSites: ['youtube.com'],
};
const LIVE: FocusStatusBody = { ...ENDED, phaseEndsAt: '2099-01-01T00:00:00Z' };
const LINK = { projectUrl: 'https://abcd.supabase.co', token: 'tok' };

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function boot(store: Record<string, unknown>, hostAccess = true) {
  const fake = fakeChrome(store, hostAccess);
  vi.stubGlobal('chrome', fake.api);
  await import('./background.ts');
  return fake;
}

test('a rule left from an ended session goes before the network answers', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise(() => {})),
  );
  const fake = await boot({ link: LINK, status: ENDED });
  fake.fire('startup');
  await vi.waitFor(() => expect(fake.rules()).toEqual([]));
});

test('without access to the sites, the session still blocks them', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(LIVE))),
  );
  const fake = await boot({ link: LINK, status: null }, false);
  fake.fire('alarm', { name: 'poll' });
  await vi.waitFor(() =>
    expect(fake.api.declarativeNetRequest.updateDynamicRules).toHaveBeenCalledWith(
      expect.objectContaining({
        addRules: [expect.objectContaining({ action: { type: 'block' } })],
      }),
    ),
  );
});

test('a rule Chrome refuses still clears the old one', async () => {
  const broken = { ...LIVE, blockedSites: ['broken.com'] };
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(broken))),
  );
  const fake = await boot({ link: LINK, status: ENDED });
  fake.fire('alarm', { name: 'poll' });
  await vi.waitFor(() => expect(fake.store.status).toEqual(broken));
  await vi.waitFor(() => expect(fake.rules()).toEqual([]));
});
