import { useLiveQuery } from 'dexie-react-hooks';
import {
  missedHabits,
  sleepyTask,
  staleTasks,
  type Level,
  type Missed,
} from '../../supabase/functions/_shared/nudges.ts';
import { addDays } from '../lib/dates';
import { db } from './db';
import { useSettings } from './settings';
import type { Task } from './types';

export interface CoachInputs {
  /** Tasks dragging on, the worst first. */
  stale: Array<{ task: Task; days: number; level: Level }>;
  /** The oldest task with no day for two weeks or more. */
  sleepy: { task: Task; days: number } | null;
  /** Habits and routines missed day after day, routines first. */
  missed: Missed[];
  /** Yesterday's tasks: how many, how many done (for the comeback). */
  yesterday: { total: number; done: number };
}

/** What the coach needs beyond today's list: the same rules as the server's notifications. */
export function useCoachInputs(today: string): CoachInputs | undefined {
  const s = useSettings();
  return useLiveQuery(async () => {
    const [open, habits, routines, logs, before] = await Promise.all([
      db.tasks.where('status').equals('open').toArray(),
      db.habits.toArray(),
      db.routines.toArray(),
      db.habitLogs.where('date').aboveOrEqual(addDays(today, -15)).toArray(),
      db.tasks.where('date').equals(addDays(today, -1)).toArray(),
    ]);
    const byId = new Map(open.map((t) => [t.id, t]));
    const sleepy = sleepyTask(open, today, s.timezone);
    const yesterday = before.filter((t) => !t.deletedAt && t.status !== 'dropped' && !t.recurrence);
    return {
      stale: staleTasks(open, today, new Date(), s.insistence).map((x) => ({
        ...x,
        task: byId.get(x.task.id)!,
      })),
      sleepy: sleepy ? { task: byId.get(sleepy.task.id)!, days: sleepy.days } : null,
      missed: missedHabits(habits, routines, logs, today, s.timezone, s.insistence),
      yesterday: {
        total: yesterday.length,
        done: yesterday.filter((t) => t.status === 'done').length,
      },
    };
  }, [today, s.insistence, s.timezone]);
}
