import { useEffect, useEffectEvent } from 'react';

/**
 * Opens what a notification points to: `?task=<id>`, `?habit=<id>`, `?focus=1`, `?review=1` or
 * `?check=<id>` (a block of the timeline whose time is over) in the address
 * at start (the app was closed), or an `open` message from the service worker (the app was open).
 */
export function useOpenLinks(
  onTask: (id: string) => void,
  onHabit: (id: string) => void,
  onFocus: () => void = () => {},
  onReview: () => void = () => {},
  onCheck: (id: string) => void = () => {},
): void {
  const open = useEffectEvent((search: string) => {
    const params = new URLSearchParams(search);
    const task = params.get('task');
    const habit = params.get('habit');
    const check = params.get('check');
    if (check) onCheck(check);
    else if (task) onTask(task);
    else if (habit) onHabit(habit);
    else if (params.has('focus')) onFocus();
    else if (params.has('review')) onReview();
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (['task', 'habit', 'focus', 'review', 'check'].some((k) => params.has(k))) {
      open(location.search);
      params.delete('task');
      params.delete('habit');
      params.delete('focus');
      params.delete('review');
      params.delete('check');
      const rest = params.toString();
      history.replaceState(
        null,
        '',
        `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`,
      );
    }
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; url?: string } | null;
      if (data?.type === 'open' && typeof data.url === 'string') {
        open(new URL(data.url, location.origin).search);
      }
    };
    sw.addEventListener('message', onMessage);
    return () => sw.removeEventListener('message', onMessage);
  }, []);
}
