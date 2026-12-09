import type { Project, Task } from '../data/types';
import { formatDayParts } from '../lib/format';
import { projectProgress } from '../lib/projects';

/** « 40 % · 12 restantes · avant le 31 janvier » */
export function projectMeta(project: Project, tasks: Task[]): string {
  const { open, percent } = projectProgress(tasks);
  const parts = [`${percent ?? 0} %`, `${open} ${open > 1 ? 'restantes' : 'restante'}`];
  if (project.targetDate) parts.push(`avant le ${formatDayParts(project.targetDate).dayMonth}`);
  return parts.join(' · ');
}

/** A project's bar, named after the project. */
export function ProjectBar({ project, tasks }: { project: Project; tasks: Task[] }) {
  const percent = projectProgress(tasks).percent ?? 0;
  return (
    <div
      className="en-bar"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={project.name}
    >
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}
