import type { Task } from '../data/types';
import { useWeekTasks } from '../data/weeks';
import { Section } from './Section';
import { TaskList } from './TaskList';

/** On Today: the tasks picked for this week that have no day yet, folded. */
export function WeekBlock({ today, onOpen }: { today: string; onOpen: (t: Task) => void }) {
  const tasks = useWeekTasks(today) ?? [];
  if (!tasks.length) return null;
  return (
    <Section label="Cette semaine" count={tasks.length} defaultOpen={false}>
      <TaskList label="Cette semaine" tasks={tasks} onOpen={onOpen} today={today} />
    </Section>
  );
}
