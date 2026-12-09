import { focusDoneS } from '../../supabase/functions/_shared/focus.ts';
import type { FocusSession, Task } from '../data/types';

/**
 * A task that counts in a project's lists and progress: alive, not dropped, and not a repeating
 * task or one of its copies (a daily copy would pull the bar down every day).
 */
export function countsInProject(t: Task): boolean {
  return !t.deletedAt && t.status !== 'dropped' && t.recurrence === null && t.templateId === null;
}

/** Done over done and open; null when the project has nothing yet. */
export function projectProgress(tasks: Task[]): {
  done: number;
  open: number;
  percent: number | null;
} {
  const counted = tasks.filter(countsInProject);
  const done = counted.filter((t) => t.status === 'done').length;
  const open = counted.length - done;
  return { done, open, percent: counted.length ? Math.round((done * 100) / counted.length) : null };
}

/** « Prochaines » : open tasks without a day, in the project's order (all, or the first `n`). */
export function nextTasks(tasks: Task[], n?: number): Task[] {
  const next = tasks
    .filter((t) => countsInProject(t) && t.status === 'open' && t.date === null)
    .sort((a, b) => (a.projectPosition ?? 0) - (b.projectPosition ?? 0) || a.position - b.position);
  return n === undefined ? next : next.slice(0, n);
}

/**
 * Focus minutes spent on a project: each session's focus time is shared equally between its
 * tasks, and a task's share goes to its project (repeating copies included).
 */
export function projectFocusMinutes(
  projectId: string,
  tasks: Task[],
  sessions: FocusSession[],
  now: Date,
): number {
  const projectOf = new Map(tasks.map((t) => [t.id, t.projectId]));
  let seconds = 0;
  for (const s of sessions) {
    if (s.deletedAt || !s.taskIds.length) continue;
    const mine = s.taskIds.filter((id) => projectOf.get(id) === projectId).length;
    if (mine) seconds += (focusDoneS(s, now) * mine) / s.taskIds.length;
  }
  return Math.floor(seconds / 60);
}
