import { useEffect, useState } from 'react';
import { localDate } from './dates';

/** Milliseconds until the next local midnight (plus a small margin). */
function msToMidnight(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime() + 50;
}

/**
 * Today's local date, kept current: it flips at midnight while the app is open,
 * and is re-read when the app comes back to the screen (a sleeping phone skips timers).
 */
export function useToday(): string {
  const [today, setToday] = useState(() => localDate());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      setToday(localDate());
      clearTimeout(timer);
      timer = setTimeout(refresh, msToMidnight());
    };
    timer = setTimeout(refresh, msToMidnight());
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return today;
}

/** The current time, refreshed every minute and when the app comes back to the screen. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}
