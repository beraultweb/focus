import { useEffect } from 'react';
import { useDayHabits } from '../data/habits';
import { ensureOccurrences } from '../data/recurrence';
import { useDayTasks } from '../data/tasks';
import type { Task } from '../data/types';
import { formatDayParts } from '../lib/format';
import { dayProgress, groupByTimeOfDay } from '../lib/progress';
import { useToday } from '../lib/useToday';
import { CoachMessage, DayProgress } from '../ui/encre';
import { FocusLaunch } from './FocusLaunch';
import { HabitsBlock } from './HabitsBlock';
import { LaterBlock } from './LaterBlock';
import { MomentCoach } from './MomentCoach';
import { PrioritiesBlock } from './PrioritiesBlock';
import { PushCard } from './PushCard';
import { ReviewBanner } from './ReviewBanner';
import { PRIORITY_LIMIT_TEXT, usePriorityNotice } from './priorityNotice';
import { Section } from './Section';
import { TaskList } from './TaskList';
import { UpcomingBlock } from './UpcomingBlock';
import { WeekBlock } from './WeekBlock';

export function TodayScreen({
  onOpen,
  onOpenHabit,
  onFocus,
  onReview,
}: {
  onOpen: (t: Task) => void;
  onOpenHabit: (habitId: string) => void;
  onFocus: (taskId?: string) => void;
  onReview: () => void;
}) {
  const today = useToday();
  useEffect(() => {
    void ensureOccurrences(today);
  }, [today]);
  const all = useDayTasks(today);
  const tasks = (all ?? []).filter((t) => t.status !== 'dropped');
  // Three cards; a 4th priority that came from another device falls into the normal list.
  const priorities = tasks.filter((t) => t.isPriority).slice(0, 3);
  const others = tasks.filter((t) => !priorities.includes(t));
  const habitGroups = useDayHabits(today) ?? [];
  const progress = dayProgress(
    tasks,
    habitGroups.flatMap((g) => g.habits),
  );
  const refused = usePriorityNotice();
  const { weekday, dayMonth } = formatDayParts(today);
  return (
    <>
      <div className="en-screen-day">
        <h1>{weekday}</h1>
        <p>{dayMonth}</p>
      </div>
      <ReviewBanner today={today} onOpen={onReview} />
      <PushCard />
      {progress.total ? <DayProgress done={progress.done} total={progress.total} /> : null}
      <PrioritiesBlock today={today} priorities={priorities} onOpen={onOpen} />
      <FocusLaunch
        priorityId={priorities.find((p) => p.status === 'open')?.id ?? null}
        onFocus={onFocus}
      />
      {refused ? (
        <CoachMessage tone="insist" from="Coach">
          {PRIORITY_LIMIT_TEXT}
        </CoachMessage>
      ) : (
        <MomentCoach priorities={priorities} habits={habitGroups.flatMap((g) => g.habits)} />
      )}
      <HabitsBlock groups={habitGroups} today={today} onOpen={onOpenHabit} />
      {all && tasks.length === 0 ? (
        <p className="app-empty">Rien de prévu. Ajoute ta première tâche.</p>
      ) : null}
      {groupByTimeOfDay(others).map((g) => (
        <Section key={g.label} label={g.label} count={g.tasks.length}>
          <TaskList label={g.label} tasks={g.tasks} onOpen={onOpen} today={today} />
        </Section>
      ))}
      <UpcomingBlock today={today} onOpen={onOpen} />
      <WeekBlock today={today} onOpen={onOpen} />
      <LaterBlock today={today} onOpen={onOpen} />
    </>
  );
}
