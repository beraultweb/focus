import { toggleTask } from '../data/tasks';
import type { Task } from '../data/types';
import { deadlineLevel, formatDeadline } from '../lib/deadline';
import { localDate } from '../lib/dates';
import { formatDayTitle, formatDuration } from '../lib/format';
import { useNow } from '../lib/useToday';
import { TaskCard } from '../ui/encre';

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function TaskList({
  label,
  tasks,
  onOpen,
  today = localDate(),
  showDay = false,
}: {
  label: string;
  tasks: Task[];
  onOpen: (t: Task) => void;
  today?: string;
  /** Shows each task's day, for lists that mix several days. */
  showDay?: boolean;
}) {
  // Refreshed every minute and on return to the app, so the colour follows the clock.
  const now = useNow();
  return (
    <ul className="en-stack app-list" aria-label={label}>
      {tasks.map((t) => (
        <li key={t.id}>
          <TaskCard
            title={t.title}
            day={showDay && t.date ? lowerFirst(formatDayTitle(t.date)) : undefined}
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
