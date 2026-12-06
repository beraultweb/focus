import { useUpcomingTasks } from '../data/tasks';
import type { Task } from '../data/types';
import { localDate } from '../lib/dates';
import { Section } from './Section';
import { TaskList } from './TaskList';

/**
 * Deadlines of the next 7 days, or already passed, that Today does not show elsewhere: to see
 * what is coming, not counted. Opens by itself when one is due today or late.
 */
export function UpcomingBlock({ today, onOpen }: { today: string; onOpen: (t: Task) => void }) {
  const tasks = useUpcomingTasks(today);
  if (!tasks?.length) return null;
  const pressing = tasks.some((t) => localDate(new Date(t.deadlineAt!)) <= today);
  return (
    // The key re-mounts the section when it becomes pressing, so it opens.
    <Section key={String(pressing)} label="À venir" count={tasks.length} defaultOpen={pressing}>
      <TaskList label="À venir" tasks={tasks} onOpen={onOpen} today={today} />
    </Section>
  );
}
