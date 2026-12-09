import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { createProject } from '../data/projects';
import { createTask, toggleTask } from '../data/tasks';
import { fakeDevice } from '../push/fakeDevice';
import { ProjectSheet } from './ProjectSheet';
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

test('the Projets tab keeps undated tasks without a project in « À trier »', async () => {
  await createTask({ title: 'Lire', date: null });
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Projets' }));
  const header = await screen.findByRole('button', { name: 'À trier (1)' });
  expect(screen.queryByText('Lire')).not.toBeInTheDocument();
  await user.click(header);
  expect(screen.getByText('Lire')).toBeInTheDocument();
});

test('a new project shows in the list with what is left and its target date', async () => {
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Projets' }));
  await user.click(await screen.findByRole('button', { name: 'Nouveau projet' }));
  const sheet = screen.getByRole('dialog');
  await user.type(within(sheet).getByRole('textbox', { name: 'Nom du projet' }), 'Agence IA');
  const date = within(sheet).getByLabelText('Date cible');
  await user.clear(date);
  await user.type(date, '2027-01-31');
  await user.click(within(sheet).getByRole('button', { name: 'Créer le projet' }));
  const list = await screen.findByRole('list', { name: 'Projets' });
  const row = within(list).getByRole('button', { name: /Agence IA/ });
  expect(row).toHaveTextContent('0 restante');
  expect(row).toHaveTextContent('avant le 31 janvier');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test("a project's bar counts done over done and open", async () => {
  const p = await createProject({ name: 'Mémoire', targetDate: null });
  const done = await createTask({ title: 'Plan', date: null, projectId: p.id });
  await toggleTask(done.id);
  await createTask({ title: 'Intro', date: null, projectId: p.id });
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Projets' }));
  const bar = await screen.findByRole('progressbar', { name: 'Mémoire' });
  expect(bar).toHaveAttribute('aria-valuenow', '50');
  expect(screen.getByRole('button', { name: /Mémoire/ })).toHaveTextContent('50 % · 1 restante');
  expect(screen.queryByRole('button', { name: /À trier/ })).toHaveTextContent('À trier (0)');
});

test('finishing a project with open tasks asks where they go first', async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  await createTask({ title: 'Logo', date: null, projectId: p.id });
  const onClose = vi.fn();
  render(<ProjectSheet project={p} onClose={onClose} />);
  await user.click(screen.getByRole('button', { name: 'Terminer' }));
  expect(await screen.findByText('Il reste 1 tâche ouverte. Où va-t-elle ?')).toBeInTheDocument();
  expect((await db.projects.get(p.id))!.status).toBe('active');
  await user.click(screen.getByRole('button', { name: 'Remettre dans À trier' }));
  await vi.waitFor(async () => expect((await db.projects.get(p.id))!.status).toBe('done'));
  expect((await db.tasks.toArray())[0].projectId).toBeNull();
  expect(onClose).toHaveBeenCalled();
});

test('a finished project is folded at the bottom and can be reopened', async () => {
  const p = await createProject({ name: 'Ancien', targetDate: null });
  await db.projects.update(p.id, { status: 'done' });
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Projets' }));
  expect(
    await screen.findByRole('button', { name: 'Terminés et archivés (1)' }),
  ).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Ancien/ })).not.toBeInTheDocument();
  render(<ProjectSheet project={{ ...p, status: 'done' }} onClose={() => {}} />);
  await user.click(screen.getByRole('button', { name: 'Rouvrir' }));
  await vi.waitFor(async () => expect((await db.projects.get(p.id))!.status).toBe('active'));
});

test('a task added as « Un jour » is said to be in « À trier »', async () => {
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Projets' }));
  await user.click(screen.getByRole('button', { name: 'Ajouter une tâche' }));
  const sheet = screen.getByRole('dialog');
  await user.type(within(sheet).getByRole('textbox', { name: 'Nouvelle tâche' }), 'Lire{Enter}');
  expect(await within(sheet).findByText('Ajoutée dans À trier.')).toBeInTheDocument();
});

test('the closing question counts a repeating task once, not its copies', async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  await createTask({ title: 'Logo', date: null, projectId: p.id });
  const tpl = await createTask({ title: 'Veille', date: null, projectId: p.id });
  await db.tasks.update(tpl.id, { recurrence: { freq: 'daily' } });
  const copy = await createTask({ title: 'Veille', date: '2026-12-09', projectId: p.id });
  await db.tasks.update(copy.id, { templateId: tpl.id });
  render(<ProjectSheet project={p} onClose={() => {}} />);
  await user.click(screen.getByRole('button', { name: 'Archiver' }));
  expect(
    await screen.findByText('Il reste 2 tâches ouvertes. Où vont-elles ?'),
  ).toBeInTheDocument();
});
