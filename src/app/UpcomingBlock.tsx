import { useUpcomingTasks } from '../data/tasks';
import type { Task } from '../data/types';
import { Section } from './Section';
import { TaskList } from './TaskList';

/** Deadlines of the next 7 days not planned today: to see what is coming, not counted. */
export function UpcomingBlock({ today, onOpen }: { today: string; onOpen: (t: Task) => void }) {
  const tasks = useUpcomingTasks(today);
  if (!tasks?.length) return null;
  return (
    <Section label="À venir" count={tasks.length} defaultOpen={false}>
      <TaskList label="À venir" tasks={tasks} onOpen={onOpen} today={today} />
    </Section>
  );
}
