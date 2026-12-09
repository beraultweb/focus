import { coachText } from '../../supabase/functions/_shared/coach.ts';
import type { Project, Task } from '../data/types';
import { addDays } from './dates';
import { countsInProject } from './projects';

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Whole days from one 'YYYY-MM-DD' to another. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
}

/**
 * The coach's line under « Prochaines de tes projets » (spec §6.4), or null: first an active
 * project with open tasks and nothing planned in the week from `next`, otherwise the first one
 * with a target date still ahead, how many tasks are left and how many days.
 */
export function projectCoach(
  projects: Project[],
  tasks: Task[],
  next: string,
  seed: string,
): string | null {
  const active = projects
    .filter((p) => p.status === 'active' && !p.deletedAt)
    .sort((a, b) => a.position - b.position);
  const openOf = (p: Project) =>
    tasks.filter((t) => t.projectId === p.id && countsInProject(t) && t.status === 'open');
  const weekEnd = addDays(next, 6);
  const idle = active.find((p) => {
    const open = openOf(p);
    return open.length > 0 && !open.some((t) => t.date && t.date >= next && t.date <= weekEnd);
  });
  if (idle) return coachText('projectIdle', seed, 0, { title: idle.name });
  for (const p of active) {
    const left = openOf(p).length;
    const days = p.targetDate ? daysBetween(next, p.targetDate) : 0;
    if (left && days >= 1) {
      return coachText('projectTarget', seed, 0, {
        title: p.name,
        left: plural(left, 'tâche'),
        days: plural(days, 'jour'),
      });
    }
  }
  return null;
}
