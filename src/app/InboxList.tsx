import { useProjects } from '../data/projects';
import { useTemplates } from '../data/tasks';
import type { Task } from '../data/types';
import { formatRecurrence } from '../lib/format';
import { Section } from './Section';
import { TaskList } from './TaskList';

/**
 * « À trier » : tasks without a day and without a project, and the repeating tasks that belong
 * to no project (those of a project show on its page).
 */
export function InboxList({ tasks, onOpen }: { tasks: Task[]; onOpen: (t: Task) => void }) {
  const projects = useProjects();
  const live = new Set((projects ?? []).map((p) => p.id));
  const templates = useTemplates()?.filter((t) => t.projectId === null || !live.has(t.projectId));
  return (
    <>
      {tasks.length === 0 ? (
        <p className="app-empty">Rien à trier. Les tâches « Un jour » arrivent ici.</p>
      ) : null}
      <TaskList label="Tâches sans date" tasks={tasks} onOpen={onOpen} />
      {templates?.length ? (
        <Section label="Tâches récurrentes" count={templates.length}>
          <ul className="app-list app-pick" aria-label="Tâches récurrentes">
            {templates.map((t) => (
              <li key={t.id}>
                <button type="button" className="app-pick-item" onClick={() => onOpen(t)}>
                  <span className="app-pick-title">{t.title}</span>
                  <span className="app-muted">{formatRecurrence(t.recurrence!)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );
}
