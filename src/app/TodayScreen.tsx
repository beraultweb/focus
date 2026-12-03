import { useDayTasks } from '../data/tasks';
import type { Task } from '../data/types';
import { localDate } from '../lib/dates';
import { formatDayParts } from '../lib/format';
import { TaskList } from './TaskList';

export function TodayScreen({ onOpen }: { onOpen: (t: Task) => void }) {
  const today = localDate();
  const tasks = useDayTasks(today);
  const { weekday, dayMonth } = formatDayParts(today);
  return (
    <>
      <div className="en-screen-day">
        <h1>{weekday}</h1>
        <p>{dayMonth}</p>
      </div>
      {tasks && tasks.length === 0 ? (
        <p className="app-empty">Rien de prévu. Ajoute ta première tâche.</p>
      ) : null}
      <TaskList label="Tâches du jour" tasks={tasks ?? []} onOpen={onOpen} />
    </>
  );
}
