import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { createProject } from '../data/projects';
import { createTask, toggleTask, updateTask } from '../data/tasks';
import type { FocusSession } from '../data/types';
import { fakeDevice } from '../push/fakeDevice';
import { Shell } from './Shell';

const user = userEvent.setup();

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 9, 12, 0)); // Wednesday 9 December
  fakeDevice({ iphone: false, standalone: false });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function openProject(name: string) {
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Projets' }));
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${name}`) }));
  return screen.findByRole('heading', { name, level: 1 });
}

const titles = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((li) => li.querySelector('.en-task-title')?.textContent ?? li.textContent);

test("a project's tasks are split into Prochaines, Prévues and Fait", async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: '2027-01-31' });
  await createTask({ title: 'Logo', date: null, projectId: p.id });
  await createTask({ title: 'Devis', date: '2026-12-11', projectId: p.id });
  const done = await createTask({ title: 'Nom', date: null, projectId: p.id });
  await toggleTask(done.id);
  await openProject('Agence IA');
  expect(screen.getByText(/avant le 31 janvier/i)).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Agence IA' })).toHaveAttribute(
    'aria-valuenow',
    '33',
  );
  expect(within(screen.getByRole('list', { name: 'Prochaines' })).getByText('Logo')).toBeTruthy();
  const planned = screen.getByRole('list', { name: 'Prévues' });
  expect(within(planned).getByText('Devis')).toBeInTheDocument();
  expect(within(planned).getByText(/vendredi 11 décembre/)).toBeInTheDocument();
  expect(within(screen.getByRole('list', { name: 'Fait' })).getByText('Nom')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Retour aux projets' }));
  expect(await screen.findByRole('list', { name: 'Projets' })).toBeInTheDocument();
});

test('« Descendre » swaps two next tasks, and a quick add goes last without a day', async () => {
  const p = await createProject({ name: 'Mémoire', targetDate: null });
  await createTask({ title: 'Plan', date: null, projectId: p.id });
  await createTask({ title: 'Intro', date: null, projectId: p.id });
  await openProject('Mémoire');
  await user.click(screen.getByRole('button', { name: 'Descendre : Plan' }));
  await vi.waitFor(() =>
    expect(titles(screen.getByRole('list', { name: 'Prochaines' }))).toEqual(['Intro', 'Plan']),
  );
  await user.type(screen.getByRole('textbox', { name: 'Nouvelle tâche' }), 'Conclusion{Enter}');
  await vi.waitFor(() =>
    expect(titles(screen.getByRole('list', { name: 'Prochaines' }))).toEqual([
      'Intro',
      'Plan',
      'Conclusion',
    ]),
  );
  const added = (await db.tasks.toArray()).find((t) => t.title === 'Conclusion')!;
  expect(added).toMatchObject({ date: null, projectId: p.id });
});

test('a repeating task of the project shows only under « Récurrentes »', async () => {
  const p = await createProject({ name: 'Sport', targetDate: null });
  await createTask({ title: 'Course', date: null, projectId: p.id });
  const tpl = await createTask({ title: 'Étirements', date: null, projectId: p.id });
  await updateTask(tpl.id, { recurrence: { freq: 'daily' } });
  await openProject('Sport');
  expect(titles(screen.getByRole('list', { name: 'Prochaines' }))).toEqual(['Course']);
  expect(screen.getByRole('progressbar', { name: 'Sport' })).toHaveAttribute('aria-valuenow', '0');
  await user.click(screen.getByRole('button', { name: 'Récurrentes (1)' }));
  expect(
    within(screen.getByRole('list', { name: 'Récurrentes' })).getByText('Étirements'),
  ).toBeInTheDocument();
});

test("the focus line shares a session's time between its tasks' projects", async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  const q = await createProject({ name: 'Mémoire', targetDate: null });
  const a = await createTask({ title: 'Logo', date: null, projectId: p.id });
  const b = await createTask({ title: 'Plan', date: null, projectId: q.id });
  const session: FocusSession = {
    id: 's1',
    userId: null,
    taskIds: [a.id, b.id],
    plannedMin: 50,
    breakMin: 10,
    startedAt: '2026-12-09T08:00:00.000Z',
    endsAt: '2026-12-09T08:50:00.000Z',
    pausedAt: null,
    focusS: 50 * 60,
    status: 'done',
    outcomeNote: null,
    createdAt: '2026-12-09T08:00:00.000Z',
    updatedAt: null,
    clientUpdatedAt: '2026-12-09T08:50:00.000Z',
    deletedAt: null,
  };
  await db.focusSessions.put(session);
  await openProject('Agence IA');
  expect(await screen.findByText('Focus 25 min')).toBeInTheDocument();
});

test("the task sheet's « Projet » field moves a task out of « À trier »", async () => {
  await createProject({ name: 'Agence IA', targetDate: null });
  await createTask({ title: 'Lire', date: null });
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Projets' }));
  await user.click(await screen.findByRole('button', { name: 'À trier (1)' }));
  await user.click(screen.getByRole('button', { name: 'Lire' }));
  const sheet = screen.getByRole('dialog');
  await within(sheet).findByRole('option', { name: 'Agence IA' });
  await user.selectOptions(within(sheet).getByRole('combobox', { name: 'Projet' }), 'Agence IA');
  await user.click(within(sheet).getByRole('button', { name: 'Fermer' }));
  expect(await screen.findByRole('button', { name: 'À trier (0)' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /^Agence IA/ }));
  expect(
    within(await screen.findByRole('list', { name: 'Prochaines' })).getByText('Lire'),
  ).toBeInTheDocument();
});

test("a task added with « + » on a project's page goes in that project", async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  await openProject('Agence IA');
  await user.click(screen.getByRole('button', { name: 'Ajouter une tâche' }));
  const sheet = screen.getByRole('dialog');
  await user.type(within(sheet).getByRole('textbox', { name: 'Nouvelle tâche' }), 'Logo{Enter}');
  expect(await within(sheet).findByText('Ajoutée au projet.')).toBeInTheDocument();
  expect((await db.tasks.toArray())[0]).toMatchObject({ projectId: p.id, date: null });
});
