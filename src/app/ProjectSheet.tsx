import { useState } from 'react';
import {
  closeProject,
  createProject,
  PROJECT_NAME_MAX,
  listProjectTasks,
  reopenProject,
  updateProject,
} from '../data/projects';
import type { Project } from '../data/types';
import { countsInProject } from '../lib/projects';
import { Button } from '../ui/encre';
import { Sheet } from './Sheet';

/** Creates a project, or edits one: name, target date, finish, archive, reopen. */
export function ProjectSheet({ project, onClose }: { project?: Project; onClose: () => void }) {
  return project ? (
    <EditProject project={project} onClose={onClose} />
  ) : (
    <NewProject onClose={onClose} />
  );
}

function NewProject({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [targetDate, setTargetDate] = useState('');
  return (
    <Sheet label="Nouveau projet" onClose={onClose}>
      <form
        className="app-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          await createProject({ name, targetDate: targetDate || null });
          onClose();
        }}
      >
        <input
          className="app-input app-title-input"
          aria-label="Nom du projet"
          placeholder="Nom du projet"
          value={name}
          maxLength={PROJECT_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
        />
        <label className="app-field">
          <span className="app-field-label">Date cible</span>
          <input
            type="date"
            className="app-input"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
          />
        </label>
        <Button type="submit" disabled={!name.trim()}>
          Créer le projet
        </Button>
      </form>
    </Sheet>
  );
}

function EditProject({ project, onClose }: { project: Project; onClose: () => void }) {
  const [name, setName] = useState(project.name);
  // Asked before closing a project that still has open tasks: how many, and for which status.
  const [closing, setClosing] = useState<{ status: 'done' | 'archived'; open: number } | null>(
    null,
  );
  const ask = async (status: 'done' | 'archived') => {
    // Open tasks and repeating tasks; a repeating task's copies follow it without being counted.
    const open = (await listProjectTasks(project.id)).filter(
      (t) => t.status === 'open' && (countsInProject(t) || t.recurrence !== null),
    ).length;
    if (open) setClosing({ status, open });
    else await close(status);
  };
  const close = async (status: 'done' | 'archived', openTasks: 'inbox' | 'drop' = 'inbox') => {
    await closeProject(project.id, status, openTasks);
    onClose();
  };
  return (
    <Sheet label={project.name} onClose={onClose}>
      <input
        className="app-input app-title-input"
        aria-label="Nom du projet"
        value={name}
        maxLength={PROJECT_NAME_MAX}
        onChange={(e) => {
          setName(e.target.value);
          void updateProject(project.id, { name: e.target.value });
        }}
      />
      <label className="app-field">
        <span className="app-field-label">Date cible</span>
        <input
          type="date"
          className="app-input"
          value={project.targetDate ?? ''}
          onChange={(e) => void updateProject(project.id, { targetDate: e.target.value || null })}
        />
      </label>
      {project.status !== 'active' ? (
        <Button variant="secondary" onClick={() => void reopenProject(project.id).then(onClose)}>
          Rouvrir
        </Button>
      ) : closing ? (
        <div className="app-form" role="group" aria-label="Tâches ouvertes">
          <p>
            {closing.open > 1
              ? `Il reste ${closing.open} tâches ouvertes. Où vont-elles ?`
              : 'Il reste 1 tâche ouverte. Où va-t-elle ?'}
          </p>
          <Button variant="secondary" onClick={() => void close(closing.status, 'inbox')}>
            Remettre dans À trier
          </Button>
          <Button variant="danger" onClick={() => void close(closing.status, 'drop')}>
            Abandonner
          </Button>
        </div>
      ) : (
        <div className="app-row">
          <Button variant="secondary" onClick={() => void ask('done')}>
            Terminer
          </Button>
          <Button variant="secondary" onClick={() => void ask('archived')}>
            Archiver
          </Button>
        </div>
      )}
    </Sheet>
  );
}
