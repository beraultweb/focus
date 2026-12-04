import { act, renderHook } from '@testing-library/react';
import { useToday } from './useToday';

afterEach(() => vi.useRealTimers());

test('the day changes at local midnight without a reload', () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(new Date(2026, 11, 3, 23, 59, 30));
  const { result } = renderHook(() => useToday());
  expect(result.current).toBe('2026-12-03');
  act(() => vi.advanceTimersByTime(60_000));
  expect(result.current).toBe('2026-12-04');
});

test('the day is re-read when the app comes back to the screen', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 3, 22, 0));
  const { result } = renderHook(() => useToday());
  // The phone slept: timers did not run, but the clock moved on.
  vi.setSystemTime(new Date(2026, 11, 4, 7, 0));
  act(() => document.dispatchEvent(new Event('visibilitychange')));
  expect(result.current).toBe('2026-12-04');
});
