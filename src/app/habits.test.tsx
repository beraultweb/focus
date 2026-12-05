import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { createHabit, createRoutine } from '../data/habits';
import { createTask } from '../data/tasks';
import { localDate } from '../lib/dates';
import { Shell } from './Shell';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

afterEach(() => {
  vi.useRealTimers();
});

test('create a habit and check it from Today in one tap', async () => {
  render(<Shell />);
  await userEvent.click(screen.getByRole('button', { name: 'Habitudes' }));
  expect(await screen.findByText(/Pas encore d'habitude/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Ajouter une habitude' }));
  const add = await screen.findByRole('dialog', { name: 'Nouvelle habitude' });
  await userEvent.type(
    within(add).getByRole('textbox', { name: 'Nouvelle habitude' }),
    'Méditer{Enter}',
  );
  const sheet = await screen.findByRole('dialog', { name: 'Méditer' });
  await userEvent.click(within(sheet).getByRole('button', { name: 'Fermer' }));
  await userEvent.click(screen.getByRole('button', { name: "Aujourd'hui" }));
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Fait : Méditer' }));
  expect(await screen.findByRole('checkbox', { name: 'Décocher : Méditer' })).toBeInTheDocument();
  const logs = await db.habitLogs.toArray();
  expect(logs).toHaveLength(1);
  expect(logs[0]).toMatchObject({ date: localDate(), deletedAt: null });
});

test('a habit planned for weekdays is not shown on Saturday', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 10)); // Saturday 5 December 2026
  await createHabit({ name: 'Bureau rangé', days: [1, 2, 3, 4, 5] });
  await createHabit({ name: 'Lire' });
  render(<Shell />);
  expect(await screen.findByRole('checkbox', { name: 'Fait : Lire' })).toBeInTheDocument();
  expect(screen.queryByText('Bureau rangé')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Habitudes' }));
  expect(await screen.findByText('Bureau rangé')).toBeInTheDocument();
});

test('habits are grouped by routine on Today', async () => {
  const wake = await createRoutine('Réveil');
  const night = await createRoutine('Coucher');
  await createHabit({ name: 'Étirements', routineId: wake.id });
  await createHabit({ name: 'Lire', routineId: night.id });
  await createHabit({ name: 'Boire de l’eau' });
  render(<Shell />);
  const wakeList = await screen.findByRole('list', { name: 'Réveil' });
  expect(within(wakeList).getByText('Étirements')).toBeInTheDocument();
  const nightList = screen.getByRole('list', { name: 'Coucher' });
  expect(within(nightList).getByText('Lire')).toBeInTheDocument();
  const others = screen.getByRole('list', { name: 'Autres habitudes' });
  expect(within(others).getByText('Boire de l’eau')).toBeInTheDocument();
});

test('checking a habit raises the day percentage', async () => {
  await createTask({ title: 'Ranger', date: localDate() });
  await createHabit({ name: 'Lire' });
  render(<Shell />);
  expect(await screen.findByText('0 / 2 fait')).toBeInTheDocument();
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Fait : Lire' }));
  expect(await screen.findByText('1 / 2 fait')).toBeInTheDocument();
});
