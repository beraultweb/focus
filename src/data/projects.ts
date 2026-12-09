import { useLiveQuery } from 'dexie-react-hooks';
import { newId } from '../lib/id';
import { nextTasks } from '../lib/projects';
import { db } from './db';
import { deleteTask, dropTask, nextProjectPosition } from './tasks';
import type { Project, Task } from './types';
import { patchRow, saveRow } from './write';

/** Same limit as the check constraint on public.projects.name. */
export const PROJECT_NAME_MAX = 200;

const update = (id: string, change: (p: Project) => Partial<Project>) =>
  patchRow<Project>('projects', id, change);
const updateTask = (id: string, change: (t: Task) => Partial<Task>) =>
  patchRow<Task>('tasks', id, change);

/** A new active project, after the others. */
export async function createProject(input: {
  name: string;
  targetDate: string | null;
}): Promise<Project> {
  const ts = new Date().toISOString();
  const all = await db.projects.toArray();
  const project: Project = {
    id: newId(),
    userId: null,
    name: input.name.trim().slice(0, PROJECT_NAME_MAX),
    targetDate: input.targetDate,
    position: all.reduce((max, p) => Math.max(max, p.position), 0) + 1,
    status: 'active',
    createdAt: ts,
    updatedAt: null,
    clientUpdatedAt: ts,
    deletedAt: null,
  };
  await saveRow('projects', project);
  return project;
}

export function updateProject(
  id: string,
  patch: Partial<Pick<Project, 'name' | 'targetDate'>>,
): Promise<void> {
  return update(id, (p) => ({
    ...patch,
    ...(patch.name !== undefined
      ? { name: patch.name.trim().slice(0, PROJECT_NAME_MAX) || p.name }
      : {}),
  }));
}

/**
 * Finishes or archives a project. Its open tasks never vanish with it: they go back to
 * « À trier » (keeping their day) or are dropped, as the user chose. A repeating task follows
 * the same choice: handed to « À trier », or deleted so that it stops making copies.
 */
export async function closeProject(
  id: string,
  status: 'done' | 'archived',
  openTasks: 'inbox' | 'drop',
): Promise<void> {
  const open = await db.tasks
    .where('projectId')
    .equals(id)
    .filter((t) => t.status === 'open' && !t.deletedAt)
    .toArray();
  for (const t of open) {
    if (openTasks === 'drop') await (t.recurrence !== null ? deleteTask(t.id) : dropTask(t.id));
    else await updateTask(t.id, () => ({ projectId: null, projectPosition: null }));
  }
  await update(id, () => ({ status }));
}

export function reopenProject(id: string): Promise<void> {
  return update(id, () => ({ status: 'active' }));
}

/** Puts a task in a project, last in its list; `null` takes it out. */
export async function setTaskProject(taskId: string, projectId: string | null): Promise<void> {
  const task = await db.tasks.get(taskId);
  if (!task || task.projectId === projectId) return;
  const projectPosition = projectId ? await nextProjectPosition(projectId) : null;
  await updateTask(taskId, () => ({ projectId, projectPosition }));
}

/** Moves a task one place up (-1) or down (1) in its project's « Prochaines ». */
export async function moveInProject(taskId: string, dir: -1 | 1): Promise<void> {
  const task = await db.tasks.get(taskId);
  if (!task?.projectId) return;
  const list = nextTasks(await db.tasks.where('projectId').equals(task.projectId).toArray());
  const i = list.findIndex((t) => t.id === taskId);
  const other = list[i + dir];
  if (i < 0 || !other) return;
  // Two tasks can share a place (synced from two devices): give them distinct ones.
  const [a, b] = [task.projectPosition ?? 0, other.projectPosition ?? 0];
  const [mine, theirs] = a === b ? [b + dir * 0.5, a] : [b, a];
  await updateTask(taskId, () => ({ projectPosition: mine }));
  await updateTask(other.id, () => ({ projectPosition: theirs }));
}

/** Live projects, in order. */
export function listProjects(): Promise<Project[]> {
  return db.projects.filter((p) => !p.deletedAt).sortBy('position');
}

/** Every live task of a project, repeating ones included. */
export function listProjectTasks(projectId: string): Promise<Task[]> {
  return db.tasks
    .where('projectId')
    .equals(projectId)
    .filter((t) => !t.deletedAt)
    .toArray();
}

/** Live tasks that belong to a project, any project. */
export function listTasksInProjects(): Promise<Task[]> {
  return db.tasks.filter((t) => t.projectId !== null && !t.deletedAt).toArray();
}

export function useProjects(): Project[] | undefined {
  return useLiveQuery(() => listProjects(), []);
}

export function useProject(id: string): Project | undefined {
  return useLiveQuery(() => db.projects.get(id), [id]);
}

export function useProjectTasks(projectId: string): Task[] | undefined {
  return useLiveQuery(() => listProjectTasks(projectId), [projectId]);
}

export function useTasksInProjects(): Task[] | undefined {
  return useLiveQuery(() => listTasksInProjects(), []);
}
