import { useLaterTasks } from '../data/tasks';
import type { Task } from '../data/types';
import { addDays } from '../lib/dates';
import { Section } from './Section';
import { TaskList } from './TaskList';

/** Bottom of Today: what is planned after today, so a task added for later never vanishes. */
export function LaterBlock({ today, onOpen }: { today: string; onOpen: (t: Task) => void }) {
  const tasks = useLaterTasks(today) ?? [];
  const tomorrow = addDays(today, 1);
  const next = tasks.filter((t) => t.date === tomorrow);
  const later = tasks.filter((t) => t.date !== tomorrow);
  return (
    <>
      {next.length ? (
        <Section label="Demain" count={next.length} defaultOpen={false}>
          <TaskList label="Demain" tasks={next} onOpen={onOpen} today={today} />
        </Section>
      ) : null}
      {later.length ? (
        <Section label="Plus tard" count={later.length} defaultOpen={false}>
          <TaskList label="Plus tard" tasks={later} onOpen={onOpen} today={today} showDay />
        </Section>
      ) : null}
    </>
  );
}
