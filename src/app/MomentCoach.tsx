import { coachOfMoment } from '../../supabase/functions/_shared/coach.ts';
import type { DayHabit } from '../data/habits';
import { useSettings } from '../data/settings';
import type { Task } from '../data/types';
import { useNow } from '../lib/useToday';
import { CoachMessage } from '../ui/encre';

/** The coach's word for this moment of the day, from today's priorities and habits. */
export function MomentCoach({ priorities, habits }: { priorities: Task[]; habits: DayHabit[] }) {
  const now = useNow();
  const settings = useSettings();
  const moment = coachOfMoment(now, settings, {
    priorities: priorities.map((p) => ({
      title: p.title,
      deadlineAt: p.deadlineAt,
      done: p.status === 'done',
    })),
    habits: habits.map((h) => ({ name: h.habit.name, streak: h.streak, done: h.done })),
  });
  if (!moment) return null;
  return (
    <CoachMessage tone={moment.tone} from="Coach">
      {moment.text}
    </CoachMessage>
  );
}
