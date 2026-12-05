import { useEffect, useState } from 'react';
import { setPriority } from '../data/tasks';

export const PRIORITY_LIMIT_TEXT =
  "Trois priorités, c'est le maximum. Termine ou retire l'une d'elles avant d'en ajouter une autre.";

const bus = new EventTarget();

/** Tells the screens that a fourth priority was refused. */
export function notifyPriorityLimit(): void {
  bus.dispatchEvent(new Event('limit'));
}

/** Stars a task, or shows the coach message when the day already has three priorities. */
export async function starTask(id: string): Promise<void> {
  if ((await setPriority(id, true)) === 'limit') notifyPriorityLimit();
}

/** True for a few seconds after a fourth priority was refused. */
export function usePriorityNotice(ms = 6000): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
      setOn(true);
      clearTimeout(timer);
      timer = setTimeout(() => setOn(false), ms);
    };
    bus.addEventListener('limit', show);
    return () => {
      bus.removeEventListener('limit', show);
      clearTimeout(timer);
    };
  }, [ms]);
  return on;
}
