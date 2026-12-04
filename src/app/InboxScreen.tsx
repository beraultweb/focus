import { useInboxTasks } from '../data/tasks';
import type { Task } from '../data/types';
import { TaskList } from './TaskList';

export function InboxScreen({ onOpen }: { onOpen: (t: Task) => void }) {
  const tasks = useInboxTasks();
  return (
    <>
      <h1 className="app-headline">Boîte de réception</h1>
      {tasks && tasks.length === 0 ? (
        <p className="app-empty">Ta boîte est vide. Les tâches « Un jour » arrivent ici.</p>
      ) : null}
      <TaskList label="Tâches sans date" tasks={tasks ?? []} onOpen={onOpen} />
    </>
  );
}
