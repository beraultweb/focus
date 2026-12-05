// Test helper: pretends to be Safari on a computer, Safari on an iPhone, or the installed app.
import { vi } from 'vitest';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

export interface FakeDevice {
  subscribe: ReturnType<typeof vi.fn>;
  unsubscribe: ReturnType<typeof vi.fn>;
  requestPermission: ReturnType<typeof vi.fn>;
  swListeners: Array<(e: MessageEvent) => void>;
}

export function fakeDevice(opts: {
  iphone: boolean;
  standalone: boolean;
  permission?: NotificationPermission;
  answer?: NotificationPermission;
  subscribed?: boolean;
}): FakeDevice {
  Object.defineProperty(navigator, 'userAgent', {
    value: opts.iphone ? IPHONE : MAC,
    configurable: true,
  });
  window.matchMedia = vi.fn((q: string) => ({
    matches: q.includes('standalone') ? opts.standalone : false,
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
  let sub: PushSubscription | null = null;
  const unsubscribe = vi.fn(async () => {
    sub = null;
    return true;
  });
  const makeSub = () =>
    ({
      endpoint: 'https://web.push.apple.com/abc',
      unsubscribe,
      toJSON: () => ({
        endpoint: 'https://web.push.apple.com/abc',
        keys: { p256dh: 'p256', auth: 'auth' },
      }),
    }) as unknown as PushSubscription;
  if (opts.subscribed) sub = makeSub();
  const subscribe = vi.fn(async () => (sub = makeSub()));
  const pushManager = { getSubscription: vi.fn(async () => sub), subscribe };
  const swListeners: FakeDevice['swListeners'] = [];
  Object.defineProperty(navigator, 'serviceWorker', {
    value: {
      ready: Promise.resolve({ pushManager }),
      addEventListener: (_: string, f: (e: MessageEvent) => void) => swListeners.push(f),
      removeEventListener: () => {},
    },
    configurable: true,
  });
  (window as unknown as { PushManager: unknown }).PushManager = function PushManager() {};
  const state = { permission: opts.permission ?? 'default' };
  const requestPermission = vi.fn(async () => {
    state.permission = opts.answer ?? 'granted';
    return state.permission;
  });
  (globalThis as unknown as { Notification: unknown }).Notification = {
    get permission() {
      return state.permission;
    },
    requestPermission,
  };
  return { subscribe, unsubscribe, requestPermission, swListeners };
}
