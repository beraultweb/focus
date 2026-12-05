import { useEffect, useState } from 'react';
import { notifyPriorityLimit, priorityEvents } from '../data/priorityEvents';
import { setPriority } from '../data/tasks';

export const PRIORITY_LIMIT_TEXT =
  "Trois priorités, c'est le maximum. Termine ou retire l'une d'elles avant d'en ajouter une autre.";

export { notifyPriorityLimit };
const bus = priorityEvents;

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
