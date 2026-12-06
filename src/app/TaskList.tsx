import { toggleTask } from '../data/tasks';
import type { Task } from '../data/types';
import { deadlineLevel, formatDeadline } from '../lib/deadline';
import { localDate } from '../lib/dates';
import { formatDuration } from '../lib/format';
import { useNow } from '../lib/useToday';
import { TaskCard } from '../ui/encre';

export function TaskList({
  label,
  tasks,
  onOpen,
  today = localDate(),
}: {
  label: string;
  tasks: Task[];
  onOpen: (t: Task) => void;
  today?: string;
}) {
  // Refreshed every minute and on return to the app, so the colour follows the clock.
  const now = useNow();
  return (
    <ul className="en-stack app-list" aria-label={label}>
      {tasks.map((t) => (
        <li key={t.id}>
          <TaskCard
            title={t.title}
            done={t.status === 'done'}
            duration={t.estimateMin ? formatDuration(t.estimateMin) : undefined}
            deadline={t.deadlineAt ? formatDeadline(t.deadlineAt, today) : undefined}
            deadlineLevel={t.deadlineAt ? deadlineLevel(t.deadlineAt, now) : undefined}
            repeat={Boolean(t.templateId || t.recurrence)}
            onToggle={() => void toggleTask(t.id)}
            onOpen={() => onOpen(t)}
          />
        </li>
      ))}
    </ul>
  );
}
