import { useInboxTasks, useTemplates } from '../data/tasks';
import type { Task } from '../data/types';
import { formatRecurrence } from '../lib/format';
import { Section } from './Section';
import { TaskList } from './TaskList';

export function InboxScreen({ onOpen }: { onOpen: (t: Task) => void }) {
  const tasks = useInboxTasks();
  const templates = useTemplates();
  return (
    <>
      <h1 className="app-headline">Boîte de réception</h1>
      {tasks && tasks.length === 0 ? (
        <p className="app-empty">Ta boîte est vide. Les tâches « Un jour » arrivent ici.</p>
      ) : null}
      <TaskList label="Tâches sans date" tasks={tasks ?? []} onOpen={onOpen} />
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
