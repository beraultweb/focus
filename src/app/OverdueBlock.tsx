import { dropTask, moveTask, useOverdueTasks } from '../data/tasks';
import type { Task } from '../data/types';
import { formatDayTitle } from '../lib/format';
import { ReviewItem } from '../ui/encre';
import { Section } from './Section';

/**
 * Open tasks from past days. Nothing is postponed silently: each one waits here for a decision
 * (until the evening review of phase 5 takes over).
 */
export function OverdueBlock({ today, onOpen }: { today: string; onOpen: (t: Task) => void }) {
  const tasks = useOverdueTasks(today);
  if (!tasks?.length) return null;
  return (
    <Section label="Pas encore fait" count={tasks.length} tone="accent">
      <ul className="en-stack app-list" aria-label="Pas encore fait">
        {tasks.map((t) => (
          <li key={t.id}>
            <ReviewItem
              title={t.title}
              priority={t.isPriority}
              note={formatDayTitle(t.date!)}
              onDecide={(d) => {
                if (d === 'postpone') void moveTask(t.id, today);
                else if (d === 'drop') void dropTask(t.id);
                else onOpen(t);
              }}
            />
          </li>
        ))}
      </ul>
    </Section>
  );
}
