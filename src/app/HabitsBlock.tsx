import type { DayHabitGroup } from '../data/habits';
import { HabitList } from './HabitList';
import { Section } from './Section';

export const OTHER_HABITS = 'Autres habitudes';

/** Today's habits, routine by routine. */
export function HabitsBlock({
  groups,
  today,
  onOpen,
}: {
  groups: DayHabitGroup[];
  today: string;
  onOpen: (habitId: string) => void;
}) {
  if (!groups.length) return null;
  const count = groups.reduce((n, g) => n + g.habits.length, 0);
  const named = groups.some((g) => g.routine);
  return (
    <Section label="Habitudes" count={count}>
      {groups.map((g) => {
        const label = g.routine?.name ?? OTHER_HABITS;
        return (
          <div key={g.routine?.id ?? 'none'} className="app-group">
            {named ? <p className="app-subhead">{label}</p> : null}
            <HabitList label={label} items={g.habits} date={today} onOpen={onOpen} />
          </div>
        );
      })}
    </Section>
  );
}
