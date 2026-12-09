import 'fake-indexeddb/auto';
import { db } from './db';
import {
  closeProject,
  createProject,
  moveInProject,
  reopenProject,
  setTaskProject,
  updateProject,
} from './projects';
import { createTask, deleteTask, listInboxTasks, toggleTask, updateTask } from './tasks';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const get = async (id: string) => (await db.tasks.get(id))!;
const titlesInOrder = async (projectId: string) =>
  (await db.tasks.where('projectId').equals(projectId).toArray())
    .sort((a, b) => a.projectPosition! - b.projectPosition!)
    .map((t) => t.title);

test('a project is created active, after the others, and can be edited', async () => {
  const a = await createProject({ name: 'Agence IA', targetDate: '2027-01-31' });
  const b = await createProject({ name: 'Mémoire', targetDate: null });
  expect(a).toMatchObject({ status: 'active', targetDate: '2027-01-31' });
  expect(b.position).toBeGreaterThan(a.position);
  await updateProject(a.id, { name: 'Agence', targetDate: null });
  expect(await db.projects.get(a.id)).toMatchObject({ name: 'Agence', targetDate: null });
  expect(await db.outbox.filter((e) => e.table === 'projects').count()).toBe(3);
});

test('a new task in a project goes last', async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  await createTask({ title: 'A', date: null, projectId: p.id });
  await createTask({ title: 'B', date: null, projectId: p.id });
  expect(await titlesInOrder(p.id)).toEqual(['A', 'B']);
});

test('moving up the first or down the last does nothing, otherwise swaps', async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  const a = await createTask({ title: 'A', date: null, projectId: p.id });
  await createTask({ title: 'B', date: null, projectId: p.id });
  const c = await createTask({ title: 'C', date: null, projectId: p.id });
  await moveInProject(a.id, -1);
  await moveInProject(c.id, 1);
  expect(await titlesInOrder(p.id)).toEqual(['A', 'B', 'C']);
  await moveInProject(a.id, 1);
  expect(await titlesInOrder(p.id)).toEqual(['B', 'A', 'C']);
  await moveInProject(c.id, -1);
  expect(await titlesInOrder(p.id)).toEqual(['B', 'C', 'A']);
});

test('a task put in a project goes last, and leaves it with no place', async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  await createTask({ title: 'A', date: null, projectId: p.id });
  const t = await createTask({ title: 'Lire', date: null });
  await setTaskProject(t.id, p.id);
  expect(await titlesInOrder(p.id)).toEqual(['A', 'Lire']);
  await setTaskProject(t.id, null);
  expect(await get(t.id)).toMatchObject({ projectId: null, projectPosition: null });
});

test('closing a project sends its open tasks to « À trier » or drops them', async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  const open = await createTask({ title: 'Ouverte', date: '2026-12-12', projectId: p.id });
  const done = await createTask({ title: 'Faite', date: null, projectId: p.id });
  await toggleTask(done.id);
  await closeProject(p.id, 'done', 'inbox');
  expect(await get(open.id)).toMatchObject({ projectId: null, date: '2026-12-12', status: 'open' });
  expect(await get(done.id)).toMatchObject({ projectId: p.id, status: 'done' });
  expect((await db.projects.get(p.id))!.status).toBe('done');
  await reopenProject(p.id);
  expect((await db.projects.get(p.id))!.status).toBe('active');
  const q = await createProject({ name: 'Mémoire', targetDate: null });
  const left = await createTask({ title: 'Plan', date: null, projectId: q.id });
  await closeProject(q.id, 'archived', 'drop');
  expect(await get(left.id)).toMatchObject({ status: 'dropped', projectId: q.id });
  expect((await db.projects.get(q.id))!.status).toBe('archived');
});

test('« À trier » leaves out tasks of a live project, never those of a missing one', async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  await createTask({ title: 'Dans le projet', date: null, projectId: p.id });
  await createTask({ title: 'Sans projet', date: null });
  const orphan = await createTask({ title: 'Projet inconnu', date: null });
  await db.tasks.update(orphan.id, { projectId: 'absent', projectPosition: 1 });
  const gone = await createProject({ name: 'Supprimé', targetDate: null });
  await createTask({ title: 'Projet supprimé', date: null, projectId: gone.id });
  await db.projects.update(gone.id, { deletedAt: '2026-12-09T10:00:00Z' });
  const deleted = await createTask({ title: 'Effacée', date: null });
  await deleteTask(deleted.id);
  expect((await listInboxTasks()).map((t) => t.title).sort()).toEqual([
    'Projet inconnu',
    'Projet supprimé',
    'Sans projet',
  ]);
});

test("a repeating task's copy sent to « Un jour » shows in « À trier »", async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  const copy = await createTask({ title: 'Veille', date: '2026-12-09', projectId: p.id });
  await db.tasks.update(copy.id, { templateId: 'tpl' });
  await db.tasks.update(copy.id, { date: null });
  expect((await listInboxTasks()).map((t) => t.title)).toEqual(['Veille']);
});

test('closing a project stops its repeating task or hands it to « À trier »', async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  const tpl = await createTask({ title: 'Veille', date: null, projectId: p.id });
  await updateTask(tpl.id, { recurrence: { freq: 'daily' } });
  await closeProject(p.id, 'archived', 'drop');
  expect((await get(tpl.id)).deletedAt).not.toBeNull();
  const q = await createProject({ name: 'Mémoire', targetDate: null });
  const kept = await createTask({ title: 'Lecture', date: null, projectId: q.id });
  await updateTask(kept.id, { recurrence: { freq: 'daily' } });
  await closeProject(q.id, 'done', 'inbox');
  expect(await get(kept.id)).toMatchObject({ projectId: null, deletedAt: null });
});
