import { useEffect, useEffectEvent } from 'react';

/**
 * Opens what a notification points to: `?task=<id>`, `?habit=<id>` or `?focus=1` in the address
 * at start (the app was closed), or an `open` message from the service worker (the app was open).
 */
export function useOpenLinks(
  onTask: (id: string) => void,
  onHabit: (id: string) => void,
  onFocus: () => void = () => {},
): void {
  const open = useEffectEvent((search: string) => {
    const params = new URLSearchParams(search);
    const task = params.get('task');
    const habit = params.get('habit');
    if (task) onTask(task);
    else if (habit) onHabit(habit);
    else if (params.has('focus')) onFocus();
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.has('task') || params.has('habit') || params.has('focus')) {
      open(location.search);
      params.delete('task');
      params.delete('habit');
      params.delete('focus');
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
