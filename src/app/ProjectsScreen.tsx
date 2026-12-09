import { useState } from 'react';
import { useProjects, useTasksInProjects } from '../data/projects';
import { useInboxTasks } from '../data/tasks';
import type { Project, Task } from '../data/types';
import { Button } from '../ui/encre';
import { InboxList } from './InboxList';
import { ProjectBar, projectMeta } from './ProjectProgress';
import { ProjectSheet } from './ProjectSheet';
import { Section } from './Section';

/** The Projets tab: « À trier » on top, then the active projects, the closed ones folded. */
export function ProjectsScreen({
  onOpen,
  onOpenProject,
}: {
  onOpen: (t: Task) => void;
  onOpenProject: (id: string) => void;
}) {
  const inbox = useInboxTasks();
  const projects = useProjects();
  const tasks = useTasksInProjects();
  const [creating, setCreating] = useState(false);
  if (!inbox || !projects || !tasks) return null;
  const active = projects.filter((p) => p.status === 'active');
  const closed = projects.filter((p) => p.status !== 'active');
  const rows = (list: Project[], label: string) => (
    <ul className="app-list app-pick" aria-label={label}>
      {list.map((p) => {
        const own = tasks.filter((t) => t.projectId === p.id);
        return (
          <li key={p.id}>
            <button
              type="button"
              className="app-pick-item app-project-row"
              onClick={() => onOpenProject(p.id)}
            >
              <span className="app-pick-title">{p.name}</span>
              <ProjectBar project={p} tasks={own} />
              <span className="app-muted">{projectMeta(p, own)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
  return (
    <>
      <h1 className="app-headline">Projets</h1>
      <Section label="À trier" count={inbox.length} defaultOpen={false}>
        <InboxList tasks={inbox} onOpen={onOpen} />
      </Section>
      <section className="app-block">
        {active.length ? (
          rows(active, 'Projets')
        ) : (
          <p className="app-empty">Un projet garde ses tâches en avance, dans l'ordre.</p>
        )}
        <Button variant="secondary" icon="plus" onClick={() => setCreating(true)}>
          Nouveau projet
        </Button>
      </section>
      {closed.length ? (
        <Section label="Terminés et archivés" count={closed.length} defaultOpen={false}>
          {rows(closed, 'Terminés et archivés')}
        </Section>
      ) : null}
      {creating ? <ProjectSheet onClose={() => setCreating(false)} /> : null}
    </>
  );
}
