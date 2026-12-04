import { applyTheme } from './theme';

function mockMatchMedia(initialDark: boolean) {
  const listeners = new Set<(e: { matches: boolean }) => void>();
  const mql = {
    matches: initialDark,
    addEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.add(l),
    removeEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.delete(l),
  };
  window.matchMedia = vi.fn().mockReturnValue(mql) as unknown as typeof window.matchMedia;
  return {
    set(dark: boolean) {
      mql.matches = dark;
      listeners.forEach((l) => l({ matches: dark }));
    },
    count: () => listeners.size,
  };
}

test('forced dark sets data-theme', () => {
  mockMatchMedia(false);
  applyTheme('dark');
  expect(document.documentElement.dataset.theme).toBe('dark');
});

test('system follows prefers-color-scheme and its changes', () => {
  const mq = mockMatchMedia(true);
  const stop = applyTheme('system');
  expect(document.documentElement.dataset.theme).toBe('dark');
  mq.set(false);
  expect(document.documentElement.dataset.theme).toBe('light');
  stop();
  expect(mq.count()).toBe(0);
});
