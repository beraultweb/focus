import { coachOfMoment, nowSuggestion } from '../../supabase/functions/_shared/coach.ts';
import { useCoachInputs } from '../data/coach';
import type { DayHabit } from '../data/habits';
import { useSettings } from '../data/settings';
import type { Task } from '../data/types';
import { useNow } from '../lib/useToday';
import { CoachMessage } from '../ui/encre';

/**
 * The coach's word for this moment of the day, and under it « Maintenant » : a task that fits
 * before the next block. Tapping either opens what it talks about.
 */
export function MomentCoach({
  today,
  tasks,
  priorities,
  habits,
  onOpen,
  onOpenHabit,
}: {
  today: string;
  /** Today's tasks, dropped ones left out. */
  tasks: Task[];
  priorities: Task[];
  habits: DayHabit[];
  onOpen: (t: Task) => void;
  onOpenHabit: (habitId: string) => void;
}) {
  const now = useNow();
  const settings = useSettings();
  const inputs = useCoachInputs(today);
  const stale = inputs?.stale[0];
  const sleepy = inputs?.sleepy;
  const moment = coachOfMoment(now, settings, {
    priorities: priorities.map((p) => ({
      title: p.title,
      deadlineAt: p.deadlineAt,
      done: p.status === 'done',
    })),
    tasks: tasks
      .filter((t) => !t.isPriority)
      .map((t) => ({ title: t.title, deadlineAt: t.deadlineAt, done: t.status === 'done' })),
    habits: habits.map((h) => ({
      id: h.habit.id,
      name: h.habit.name,
      streak: h.streak,
      done: h.done,
    })),
    stale: stale
      ? {
          id: stale.task.id,
          title: stale.task.title,
          days: stale.days,
          level: stale.level,
          postponed: stale.task.postponedCount,
        }
      : null,
    missed: inputs?.missed[0] ?? null,
    sleepy: sleepy ? { id: sleepy.task.id, title: sleepy.task.title, days: sleepy.days } : null,
    today: { total: tasks.length, done: tasks.filter((t) => t.status === 'done').length },
    yesterday: inputs?.yesterday,
  });

  // Today's tasks waiting for an hour, and the ones dragging on, even from an earlier day.
  const byId = new Map<string, Task>();
  const candidates = new Map<string, Parameters<typeof nowSuggestion>[2]['candidates'][number]>();
  const candidate = (t: Task, isStale: boolean) => {
    byId.set(t.id, t);
    candidates.set(t.id, {
      id: t.id,
      title: t.title,
      estimateMin: t.estimateMin,
      isPriority: t.isPriority,
      stale: isStale,
    });
  };
  for (const t of tasks) if (t.status === 'open' && !t.time && !t.evening) candidate(t, false);
  for (const s of inputs?.stale ?? []) candidate(s.task, true);
  const suggestion = inputs
    ? nowSuggestion(now, settings, {
        blocks: tasks
          .filter((t) => t.time)
          .map((t) => ({ time: t.time!, estimateMin: t.estimateMin })),
        candidates: [...candidates.values()],
      })
    : null;

  const target = moment?.target;
  const open = () => {
    if (!target) return;
    if (target.kind === 'habit') onOpenHabit(target.id);
    else {
      const t = target.id === stale?.task.id ? stale.task : sleepy?.task;
      if (t) onOpen(t);
    }
  };
  const next = suggestion ? byId.get(suggestion.taskId) : undefined;
  return (
    <>
      {moment ? (
        <CoachMessage tone={moment.tone} from="Coach">
          {target ? (
            <button type="button" className="app-coach-link" onClick={open}>
              {moment.text}
            </button>
          ) : (
            moment.text
          )}
        </CoachMessage>
      ) : null}
      {suggestion && next ? (
        <button type="button" className="app-now" onClick={() => onOpen(next)}>
          <strong>Maintenant</strong>
          {suggestion.text.replace(/^Maintenant/, '')}
        </button>
      ) : null}
    </>
  );
}
