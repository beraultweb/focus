import { toggleHabitLog, type DayHabit } from '../data/habits';
import { formatHour } from '../lib/format';
import { HabitRow, type IconName } from '../ui/encre';

/** Habits as rows: one tap on the circle checks the day, a tap on the name opens the habit. */
export function HabitList({
  label,
  items,
  date,
  onOpen,
}: {
  label: string;
  items: DayHabit[];
  date: string;
  onOpen: (habitId: string) => void;
}) {
  return (
    <ul className="en-stack app-list" aria-label={label}>
      {items.map(({ habit, done, streak, week }) => (
        <li key={habit.id}>
          <HabitRow
            title={habit.name}
            icon={(habit.icon as IconName | null) ?? undefined}
            done={done}
            streak={streak}
            week={week}
            time={habit.reminderTime ? formatHour(habit.reminderTime) : undefined}
            onToggle={() => void toggleHabitLog(habit.id, date)}
            onOpen={() => onOpen(habit.id)}
          />
        </li>
      ))}
    </ul>
  );
}
