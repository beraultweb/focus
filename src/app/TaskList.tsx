import { toggleTask } from '../data/tasks';
import type { Task } from '../data/types';
import { formatDuration } from '../lib/format';
import { TaskCard } from '../ui/encre';

export function TaskList({
  label,
  tasks,
  onOpen,
}: {
  label: string;
  tasks: Task[];
  onOpen: (t: Task) => void;
}) {
  return (
    <ul className="en-stack app-list" aria-label={label}>
      {tasks.map((t) => (
        <li key={t.id}>
          <TaskCard
            title={t.title}
            done={t.status === 'done'}
            duration={t.estimateMin ? formatDuration(t.estimateMin) : undefined}
            onToggle={() => void toggleTask(t.id)}
            onOpen={() => onOpen(t)}
          />
        </li>
      ))}
    </ul>
  );
}
