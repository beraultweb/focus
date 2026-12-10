import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { createTask, dropTask } from '../data/tasks';
import { fakeDevice } from '../push/fakeDevice';
import { setWeekOf } from '../data/weeks';
import { Shell } from './Shell';

const user = userEvent.setup();

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12, 0)); // Monday 7 December
  fakeDevice({ iphone: false, standalone: false });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('a task for tomorrow waits in a folded « Demain » section', async () => {
  await createTask({ title: 'Banque', date: '2026-12-08' });
  render(<Shell />);
  const header = await screen.findByRole('button', { name: 'Demain (1)' });
  expect(screen.queryByRole('list', { name: 'Demain' })).not.toBeInTheDocument();
  await user.click(header);
  const list = screen.getByRole('list', { name: 'Demain' });
  expect(within(list).getByText('Banque')).toBeInTheDocument();
});

test('a task planned later shows its day in « Plus tard »', async () => {
  await createTask({ title: 'Dentiste', date: '2026-12-10' });
  const dropped = await createTask({ title: 'Oubliée', date: '2026-12-11' });
  await dropTask(dropped.id);
  render(<Shell />);
  await user.click(await screen.findByRole('button', { name: 'Plus tard (1)' }));
  const list = screen.getByRole('list', { name: 'Plus tard' });
  expect(within(list).getByText('Dentiste')).toBeInTheDocument();
  expect(within(list).getByText('jeudi 10 décembre')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Demain/ })).not.toBeInTheDocument();
});

test('the new task sheet says where a task goes when it is not today', async () => {
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Ajouter une tâche' }));
  const sheet = screen.getByRole('dialog', { name: 'Nouvelle tâche' });
  const input = within(sheet).getByRole('textbox', { name: 'Nouvelle tâche' });
  await user.type(input, 'Lait{Enter}');
  await vi.waitFor(async () => expect(await db.tasks.count()).toBe(1));
  expect(within(sheet).queryByText(/^Ajoutée/)).not.toBeInTheDocument();
  await user.click(within(sheet).getByRole('button', { name: 'Demain' }));
  await user.type(input, 'Banque{Enter}');
  expect(await within(sheet).findByText('Ajoutée pour demain.')).toBeInTheDocument();
  await user.click(within(sheet).getByRole('button', { name: 'Un jour' }));
  expect(within(sheet).queryByText(/^Ajoutée/)).not.toBeInTheDocument();
  await user.type(input, 'Lire{Enter}');
  expect(await within(sheet).findByText('Ajoutée dans À trier.')).toBeInTheDocument();
});

test('a task with only a deadline says the day it went to', async () => {
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Ajouter une tâche' }));
  const sheet = screen.getByRole('dialog', { name: 'Nouvelle tâche' });
  await user.click(within(sheet).getByRole('button', { name: 'Un jour' }));
  await user.type(within(sheet).getByLabelText(/Échéance/), '2026-12-10T18:00');
  await user.type(within(sheet).getByRole('textbox', { name: 'Nouvelle tâche' }), 'Rendu{Enter}');
  expect(await within(sheet).findByText('Ajoutée pour jeudi 10 décembre.')).toBeInTheDocument();
});

test("a task picked for this week waits in a folded « Cette semaine », next week's does not", async () => {
  const now = await createTask({ title: 'Site', date: null });
  await setWeekOf(now.id, '2026-12-07');
  const next = await createTask({ title: 'Devis', date: null });
  await setWeekOf(next.id, '2026-12-14');
  render(<Shell />);
  await user.click(await screen.findByRole('button', { name: 'Cette semaine (1)' }));
  const list = screen.getByRole('list', { name: 'Cette semaine' });
  expect(within(list).getByText('Site')).toBeInTheDocument();
  expect(screen.queryByText('Devis')).not.toBeInTheDocument();
});
