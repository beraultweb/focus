import { useEffect, useState } from 'react';
import { useDayHabits } from '../data/habits';
import { ensureOccurrences } from '../data/recurrence';
import { useDayTasks } from '../data/tasks';
import type { Task } from '../data/types';
import { formatDayParts } from '../lib/format';
import { dayProgress, groupByTimeOfDay } from '../lib/progress';
import { addDays } from '../lib/dates';
import { useToday } from '../lib/useToday';
import { Button, CoachMessage, DayProgress, IconButton, SegmentedControl } from '../ui/encre';
import { FocusLaunch } from './FocusLaunch';
import { HabitsBlock } from './HabitsBlock';
import { LaterBlock } from './LaterBlock';
import { MomentCoach } from './MomentCoach';
import { PrioritiesBlock } from './PrioritiesBlock';
import { PushCard } from './PushCard';
import { ReviewBanner } from './ReviewBanner';
import { PRIORITY_LIMIT_TEXT, usePriorityNotice } from './priorityNotice';
import { Section } from './Section';
import { Timeline } from './Timeline';
import { TaskList } from './TaskList';
import { UpcomingBlock } from './UpcomingBlock';
import { WeekBlock } from './WeekBlock';

const VIEW_KEY = 'focus.todayView';
type View = 'Liste' | 'Timeline';
const savedView = (): View =>
  localStorage.getItem(VIEW_KEY) === 'Timeline' ? 'Timeline' : 'Liste';

export function TodayScreen({
  onOpen,
  onOpenHabit,
  onFocus,
  onReview,
  onAddAt,
  onCheck,
}: {
  onOpen: (t: Task) => void;
  onOpenHabit: (habitId: string) => void;
  onFocus: (taskId?: string) => void;
  onReview: () => void;
  /** A slot tapped on the timeline: add a task on that day at that hour. */
  onAddAt: (date: string, time: string) => void;
  /** A late block: ask what became of it. */
  onCheck: (t: Task) => void;
}) {
  const today = useToday();
  const [view, setViewState] = useState<View>(savedView);
  const setView = (v: View) => {
    localStorage.setItem(VIEW_KEY, v);
    setViewState(v);
  };
  // The day the timeline shows; null follows today, even past midnight.
  const [picked, setPicked] = useState<string | null>(null);
  const shown = view === 'Timeline' && picked ? picked : today;
  const move = (n: number) => {
    const next = addDays(shown, n);
    setPicked(next === today ? null : next);
  };
  useEffect(() => {
    void ensureOccurrences(today);
  }, [today]);
  // Days ahead get their recurring tasks, to plan them; past days are only looked at.
  useEffect(() => {
    if (shown > today) void ensureOccurrences(shown);
  }, [shown, today]);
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
  const { weekday, dayMonth } = formatDayParts(shown);
  const timeline = view === 'Timeline';
  const timelineOf = (day: string) => (
    <Timeline
      day={day}
      today={today}
      onOpen={onOpen}
      onOpenHabit={onOpenHabit}
      onAddAt={(time) => onAddAt(day, time)}
      onCheck={onCheck}
    />
  );
  const head = (
    <>
      <div className={timeline ? 'en-screen-day app-day-head' : 'en-screen-day'}>
        {timeline ? (
          <IconButton
            label="Jour précédent"
            icon="chevron-left"
            tone="soft"
            onClick={() => move(-1)}
          />
        ) : null}
        <div>
          <h1>{weekday}</h1>
          <p>{dayMonth}</p>
        </div>
        {timeline ? (
          <IconButton
            label="Jour suivant"
            icon="chevron-right"
            tone="soft"
            onClick={() => move(1)}
          />
        ) : null}
      </div>
      <div className="app-view-switch">
        <SegmentedControl
          label="Vue"
          options={['Liste', 'Timeline']}
          value={view}
          onChange={(v) => setView(v as View)}
        />
        {timeline && shown !== today ? (
          <Button variant="ghost" onClick={() => setPicked(null)}>
            Revenir à aujourd'hui
          </Button>
        ) : null}
      </div>
    </>
  );
  // Another day: only its timeline.
  if (shown !== today) {
    return (
      <>
        {head}
        {timelineOf(shown)}
      </>
    );
  }
  return (
    <>
      {head}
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
        <MomentCoach
          today={today}
          tasks={tasks}
          priorities={priorities}
          habits={habitGroups.flatMap((g) => g.habits)}
          onOpen={onOpen}
          onOpenHabit={onOpenHabit}
        />
      )}
      <HabitsBlock groups={habitGroups} today={today} onOpen={onOpenHabit} />
      {all && tasks.length === 0 ? (
        <p className="app-empty">Rien de prévu. Ajoute ta première tâche.</p>
      ) : null}
      {timeline
        ? timelineOf(today)
        : groupByTimeOfDay(others).map((g) => (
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
