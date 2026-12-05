import { useState } from 'react';
import { createRoutine, useAllHabits, type DayHabitGroup } from '../data/habits';
import { useToday } from '../lib/useToday';
import { Button, IconButton, SectionHeader } from '../ui/encre';
import { HabitList } from './HabitList';
import { OTHER_HABITS } from './HabitsBlock';

/** Every habit, routine by routine, with today's state; routines are managed from here. */
export function HabitsScreen({
  onAdd,
  onOpenHabit,
  onOpenRoutine,
}: {
  onAdd: (routineId: string | null) => void;
  onOpenHabit: (id: string) => void;
  onOpenRoutine: (id: string) => void;
}) {
  const today = useToday();
  const groups = useAllHabits(today);
  const empty = groups && !groups.some((g) => g.habits.length);
  return (
    <>
      <h1 className="app-headline">Habitudes</h1>
      {empty ? (
        <p className="app-empty">Pas encore d'habitude. Ajoute la première avec + .</p>
      ) : null}
      {(groups ?? []).map((g) => (
        <RoutineBlock
          key={g.routine?.id ?? 'none'}
          group={g}
          today={today}
          onAdd={onAdd}
          onOpenHabit={onOpenHabit}
          onOpenRoutine={onOpenRoutine}
        />
      ))}
      <div className="app-actions">
        <Button
          variant="ghost"
          icon="plus"
          onClick={async () => onOpenRoutine((await createRoutine('Nouvelle routine')).id)}
        >
          Nouvelle routine
        </Button>
      </div>
    </>
  );
}

function RoutineBlock({
  group,
  today,
  onAdd,
  onOpenHabit,
  onOpenRoutine,
}: {
  group: DayHabitGroup;
  today: string;
  onAdd: (routineId: string | null) => void;
  onOpenHabit: (id: string) => void;
  onOpenRoutine: (id: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const { routine, habits } = group;
  const label = routine?.name ?? OTHER_HABITS;
  return (
    <section className="app-block">
      <div className="app-routine-head">
        <SectionHeader
          label={label}
          count={habits.length}
          expanded={open}
          onToggle={() => setOpen((o) => !o)}
          onAdd={() => onAdd(routine?.id ?? null)}
        />
        {routine ? (
          <IconButton
            label={`Modifier ${routine.name}`}
            icon="more"
            tone="soft"
            onClick={() => onOpenRoutine(routine.id)}
          />
        ) : null}
      </div>
      {open && habits.length ? (
        <HabitList label={label} items={habits} date={today} onOpen={onOpenHabit} />
      ) : null}
      {open && !habits.length ? (
        <p className="app-muted">Aucune habitude dans cette routine.</p>
      ) : null}
    </section>
  );
}
