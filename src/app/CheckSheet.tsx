import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { completeTask } from '../data/tasks';
import { extendTask, laterToday, tomorrowTask } from '../data/timeline';
import { blockOf, toHHMM } from '../lib/timeline';
import { Button } from '../ui/encre';
import { Sheet } from './Sheet';

/** How long « C'est déjà réglé. » stays before the sheet closes by itself. */
const SETTLED_MS = 1500;
/** A task opened from a notification may not be on the device yet: the pull brings it. */
const WAIT_MS = 5000;

/**
 * « Où en est cette tâche ? »: opened by a late block or by a notification, it asks what became
 * of a task whose time is over. One tap does it and closes.
 */
export function CheckSheet({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  // `null` while loading; `undefined` once read and missing.
  const task = useLiveQuery(async () => (await db.tasks.get(taskId)) ?? null, [taskId], undefined);
  const loaded = task !== undefined;
  const missing = loaded && !task;
  const [gaveUp, setGaveUp] = useState(false);
  const settled = !!task && (task.deletedAt !== null || task.status !== 'open');

  useEffect(() => {
    if (!missing) return;
    const timer = setTimeout(() => setGaveUp(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, [missing]);

  const ending = settled || (missing && gaveUp);
  useEffect(() => {
    if (!ending) return;
    const timer = setTimeout(onClose, SETTLED_MS);
    return () => clearTimeout(timer);
  }, [ending, onClose]);

  const act = (write: (id: string) => Promise<void>) => async () => {
    await write(taskId);
    onClose();
  };

  return (
    <Sheet label="Où en est cette tâche ?" onClose={onClose}>
      {!task ? (
        missing && gaveUp ? (
          <p className="app-muted" role="status">
            Cette tâche n'est pas sur cet appareil.
          </p>
        ) : null
      ) : settled ? (
        <p className="app-muted" role="status">
          C'est déjà réglé.
        </p>
      ) : (
        <>
          <p className="app-check-task">
            {task.time
              ? (() => {
                  const b = blockOf({ time: task.time, estimateMin: task.estimateMin });
                  return `${task.title} · prévu ${toHHMM(b.startMin)}–${toHHMM(b.endMin)}`;
                })()
              : task.title}
          </p>
          <p className="app-muted">Pas encore cochée.</p>
          <div className="app-check-actions">
            <Button variant="accent" onClick={act(completeTask)}>
              Finie
            </Button>
            <Button variant="secondary" onClick={act(extendTask)}>
              Encore 15 min
            </Button>
            <Button variant="secondary" onClick={act(laterToday)}>
              Plus tard aujourd'hui
            </Button>
            <Button variant="ghost" onClick={act(tomorrowTask)}>
              Demain
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
