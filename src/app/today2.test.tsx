import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import type { Task } from '../data/types';
import { saveRow } from '../data/write';
import { createTask, setPriority, updateTask } from '../data/tasks';
import { addDays, localDate } from '../lib/dates';
import { starTask } from './priorityNotice';
import { Shell } from './Shell';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const today = () => localDate();

test('an open task from yesterday waits on Today', async () => {
  await createTask({ title: 'Envoyer le devis', date: addDays(today(), -1) });
  render(<Shell />);
  const ask = await screen.findByRole('group', { name: 'Que faire de « Envoyer le devis » ?' });
  expect(screen.getByRole('button', { name: /Pas encore fait/ })).toBeInTheDocument();
  await userEvent.click(within(ask).getByRole('button', { name: /Reporter/ }));
  const list = await screen.findByRole('list', { name: 'À tout moment' });
  expect(await within(list).findByText('Envoyer le devis')).toBeInTheDocument();
  await vi.waitFor(() =>
    expect(screen.queryByRole('button', { name: /Pas encore fait/ })).not.toBeInTheDocument(),
  );
});

test('three priorities fill the cards and a fourth is refused with a coach message', async () => {
  const [a, b, c, d] = await Promise.all(
    ['Dossier', 'Banque', 'Sport', 'Ménage'].map((title) => createTask({ title, date: today() })),
  );
  render(<Shell />);
  const empties = await screen.findAllByRole('button', { name: /Choisir une priorité/ });
  expect(empties).toHaveLength(3);
  await userEvent.click(empties[0]);
  const sheet = await screen.findByRole('dialog', { name: 'Choisir une priorité' });
  await userEvent.click(within(sheet).getByRole('button', { name: 'Dossier' }));
  expect(await screen.findByRole('checkbox', { name: 'Fait : Dossier' })).toBeInTheDocument();
  await vi.waitFor(() =>
    expect(screen.getAllByRole('button', { name: /Choisir une priorité/ })).toHaveLength(2),
  );
  await act(async () => {
    await setPriority(b.id, true);
    await setPriority(c.id, true);
  });
  await vi.waitFor(() =>
    expect(screen.queryByRole('button', { name: /Choisir une priorité/ })).not.toBeInTheDocument(),
  );
  await act(() => starTask(d.id));
  expect(await screen.findByText(/Trois priorités, c'est le maximum/)).toBeInTheDocument();
  expect(a.id).toBeTruthy();
});

test('tasks are grouped by time of day', async () => {
  await createTask({ title: 'Courir', date: today(), time: '07:30' });
  await createTask({ title: 'Réunion', date: today(), time: '14:00' });
  await createTask({ title: 'Lire', date: today(), time: '21:00' });
  await createTask({ title: 'Appeler maman', date: today() });
  render(<Shell />);
  for (const [group, title] of [
    ['Matin', 'Courir'],
    ['Après-midi', 'Réunion'],
    ['Soir', 'Lire'],
    ['À tout moment', 'Appeler maman'],
  ]) {
    const list = await screen.findByRole('list', { name: group });
    expect(await within(list).findByText(title)).toBeInTheDocument();
  }
});

test('upcoming deadlines are listed but not counted in the percentage', async () => {
  await createTask({ title: 'Ranger', date: today() });
  const later = await createTask({ title: 'Rendre le rapport', date: addDays(today(), 2) });
  const [y, m, dd] = addDays(today(), 2).split('-').map(Number);
  await updateTask(later.id, { deadlineAt: new Date(y, m - 1, dd, 14).toISOString() });
  render(<Shell />);
  expect(await screen.findByText('0 / 1 fait')).toBeInTheDocument();
  const header = await screen.findByRole('button', { name: /À venir \(1\)/ });
  expect(screen.queryByText('Rendre le rapport')).not.toBeInTheDocument();
  await userEvent.click(header);
  const list = await screen.findByRole('list', { name: 'À venir' });
  expect(within(list).getByText('Rendre le rapport')).toBeInTheDocument();
  expect(within(list).getByText(/avant 14 h/)).toBeInTheDocument();
});

test('a fourth priority that arrived from another device still shows on Today', async () => {
  const tasks = await Promise.all(
    ['Un', 'Deux', 'Trois', 'Quatre'].map((title) => createTask({ title, date: today() })),
  );
  // Another device starred them all: the server accepted the 4th because one was done.
  for (const t of tasks) {
    const starred: Task = { ...t, isPriority: true };
    await saveRow('tasks', starred);
  }
  render(<Shell />);
  for (const title of ['Un', 'Deux', 'Trois', 'Quatre'])
    expect(await screen.findByRole('checkbox', { name: `Fait : ${title}` })).toBeInTheDocument();
});

test('« À venir » opens by itself when a deadline is today or already passed', async () => {
  const t = await createTask({ title: 'Payer le loyer', date: addDays(today(), 3) });
  const [y, m, dd] = addDays(today(), -1).split('-').map(Number);
  await updateTask(t.id, { deadlineAt: new Date(y, m - 1, dd, 14).toISOString() });
  render(<Shell />);
  const list = await screen.findByRole('list', { name: 'À venir' });
  expect(within(list).getByText('Payer le loyer')).toBeInTheDocument();
});
