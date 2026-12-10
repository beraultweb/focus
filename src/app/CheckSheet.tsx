import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { completeTask } from '../data/tasks';
import { extendTask, laterToday, tomorrowTask } from '../data/timeline';
import { blockOf, toHHMM } from '../lib/timeline';
import { Button } from '../ui/encre';
import { Sheet } from './Sheet';

/** How long « C'est déjà réglé. » stays before the sheet closes by itself. */
const SETTLED_MS = 1500;

/**
 * « Où en est cette tâche ? »: opened by a late block or by a notification, it asks what became
 * of a task whose time is over. One tap does it and closes.
 */
export function CheckSheet({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  // `null` while loading; `undefined` once read and missing.
  const task = useLiveQuery(async () => (await db.tasks.get(taskId)) ?? null, [taskId], undefined);
  const loaded = task !== undefined;
  const settled = loaded && (!task || task.deletedAt !== null || task.status !== 'open');

  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(onClose, SETTLED_MS);
    return () => clearTimeout(timer);
  }, [settled, onClose]);

  const act = (write: (id: string) => Promise<void>) => async () => {
    await write(taskId);
    onClose();
  };

  return (
    <Sheet label="Où en est cette tâche ?" onClose={onClose}>
      {!loaded ? null : settled ? (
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
