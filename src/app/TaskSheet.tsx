import { deleteTask } from '../data/tasks';
import type { Task } from '../data/types';
import { formatDayTitle } from '../lib/format';
import { Button } from '../ui/encre';
import { Sheet } from './Sheet';

export function TaskSheet({ task, onClose }: { task: Task; onClose: () => void }) {
  return (
    <Sheet label={task.title} onClose={onClose}>
      <p className="app-muted">{task.date ? formatDayTitle(task.date) : 'Boîte de réception'}</p>
      <Button
        variant="danger"
        icon="trash"
        onClick={async () => {
          await deleteTask(task.id);
          onClose();
        }}
      >
        Supprimer
      </Button>
    </Sheet>
  );
}
