import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { moveInProject, useProject, useProjectTasks } from '../data/projects';
import { createTask, toggleTask } from '../data/tasks';
import type { Task } from '../data/types';
import { localDate } from '../lib/dates';
import { formatDayParts, formatDuration, formatRecurrence } from '../lib/format';
import { countsInProject, nextTasks, projectFocusMinutes } from '../lib/projects';
import { useNow } from '../lib/useToday';
import { Button, IconButton, QuickAdd, TaskCard } from '../ui/encre';
import { ProjectBar } from './ProjectProgress';
import { ProjectSheet } from './ProjectSheet';
import { Section } from './Section';
import { TaskList } from './TaskList';

const byDate = (a: Task, b: Task) =>
  a.date! < b.date! ? -1 : a.date! > b.date! ? 1 : a.position - b.position;

/** A project's page: what comes next, what is planned, what is done, and the focus spent. */
export function ProjectScreen({
  id,
  onOpen,
  onBack,
}: {
  id: string;
  onOpen: (t: Task) => void;
  onBack: () => void;
}) {
  const project = useProject(id);
  const tasks = useProjectTasks(id);
  const sessions = useLiveQuery(() => db.focusSessions.toArray(), []);
  const now = useNow();
  const [editing, setEditing] = useState(false);
  // A project deleted on another device closes its page.
  const gone = project?.deletedAt;
  useEffect(() => {
    if (gone) onBack();
  }, [gone, onBack]);
  if (!project || project.deletedAt || !tasks || !sessions) return null;
  const next = nextTasks(tasks);
  const counted = tasks.filter(countsInProject);
  const planned = counted.filter((t) => t.status === 'open' && t.date !== null).sort(byDate);
  // Done tasks, latest first, each shown with the day it was done.
  const done = counted
    .filter((t) => t.status === 'done')
    .sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''))
    .map((t) => ({ ...t, date: t.doneAt ? localDate(new Date(t.doneAt)) : t.date }));
  const templates = tasks.filter((t) => t.recurrence !== null && t.date === null);
  const focusMin = projectFocusMinutes(id, tasks, sessions, now);
  return (
    <>
      <div className="app-project-head">
        <IconButton label="Retour aux projets" icon="chevron-left" tone="soft" onClick={onBack} />
        <Button variant="ghost" onClick={() => setEditing(true)}>
          Modifier
        </Button>
      </div>
      <h1 className="app-headline">{project.name}</h1>
      <div className="app-project-summary">
        <ProjectBar project={project} tasks={tasks} />
        <p className="app-muted">
          {[
            project.targetDate ? `Avant le ${formatDayParts(project.targetDate).dayMonth}` : null,
            focusMin ? `Focus ${formatDuration(focusMin)}` : null,
          ]
            .filter(Boolean)
            .map((part) => (
              <span key={part} className="app-project-fact">
                {part}
              </span>
            ))}
        </p>
      </div>
      <Section label="Prochaines" count={next.length}>
        <ul className="en-stack app-list" aria-label="Prochaines">
          {next.map((t, i) => (
            <li key={t.id} className="app-next-row">
              <TaskCard
                title={t.title}
                done={false}
                duration={t.estimateMin ? formatDuration(t.estimateMin) : undefined}
                onToggle={() => void toggleTask(t.id)}
                onOpen={() => onOpen(t)}
              />
              <div className="app-next-moves">
                <IconButton
                  label={`Monter : ${t.title}`}
                  icon="chevron-down"
                  tone="soft"
                  className="app-up"
                  disabled={i === 0}
                  onClick={() => void moveInProject(t.id, -1)}
                />
                <IconButton
                  label={`Descendre : ${t.title}`}
                  icon="chevron-down"
                  tone="soft"
                  disabled={i === next.length - 1}
                  onClick={() => void moveInProject(t.id, 1)}
                />
              </div>
            </li>
          ))}
        </ul>
        <QuickAdd
          placeholder="Ajouter au projet…"
          allowPriority={false}
          onAdd={({ title }) => void createTask({ title, date: null, projectId: id })}
        />
      </Section>
      {planned.length ? (
        <Section label="Prévues" count={planned.length}>
          <TaskList label="Prévues" tasks={planned} onOpen={onOpen} showDay />
        </Section>
      ) : null}
      {done.length ? (
        <Section label="Fait" count={done.length}>
          <TaskList label="Fait" tasks={done} onOpen={onOpen} showDay />
        </Section>
      ) : null}
      {templates.length ? (
        <Section label="Récurrentes" count={templates.length} defaultOpen={false}>
          <ul className="app-list app-pick" aria-label="Récurrentes">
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
      {editing ? <ProjectSheet project={project} onClose={() => setEditing(false)} /> : null}
    </>
  );
}
