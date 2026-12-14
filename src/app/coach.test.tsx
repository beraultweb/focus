import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { createHabit, toggleHabitLog } from '../data/habits';
import { createTask, updateTask } from '../data/tasks';
import { Shell } from './Shell';

const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m);

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at(10, 15)); // Thursday 10 December, 15:00
});

afterEach(() => {
  vi.useRealTimers();
});

test('a task dragging on: the coach names it, and tapping opens it', async () => {
  await createTask({ title: 'Rapport', date: '2026-12-01' });
  render(<Shell />);
  const message = await screen.findByRole('button', { name: /9 jours.*Rapport|Rapport.*9 jours/ });
  await userEvent.click(message);
  expect(await screen.findByRole('dialog', { name: 'Rapport' })).toBeInTheDocument();
});

test('« Maintenant »: what fits before the next block, and tapping opens it', async () => {
  await createTask({ title: 'Réunion', date: '2026-12-10', time: '16:00' });
  const banque = await createTask({ title: 'Banque', date: '2026-12-10' });
  await updateTask(banque.id, { estimateMin: 15 });
  render(<Shell />);
  const now = await screen.findByRole('button', { name: /^Maintenant : Banque \(15 min\)/ });
  expect(now).toHaveTextContent('1 h');
  expect(now).toHaveTextContent('16 h');
  await userEvent.click(now);
  expect(await screen.findByRole('dialog', { name: 'Banque' })).toBeInTheDocument();
});

test('on Monday, the oldest task with no day', async () => {
  vi.setSystemTime(at(-6, 10)); // 24 November
  await createTask({ title: 'Ranger la cave', date: null });
  vi.setSystemTime(at(14, 9)); // Monday 14 December, 09:00
  render(<Shell />);
  expect(await screen.findByRole('button', { name: /Ranger la cave/ })).toHaveTextContent(
    '20 jours',
  );
});

test('a habit missed two days in a row: the coach says so, and tapping opens the habit', async () => {
  vi.setSystemTime(at(1, 8));
  const h = await createHabit({ name: 'Méditer' });
  await toggleHabitLog(h.id, '2026-12-07');
  vi.setSystemTime(at(10, 10));
  render(<Shell />);
  const message = await screen.findByRole('button', { name: /Méditer.*2 jours|2 jours.*Méditer/ });
  await userEvent.click(message);
  expect(await screen.findByRole('dialog', { name: 'Méditer' })).toBeInTheDocument();
});

test('nothing to say: no coach message, no « Maintenant »', async () => {
  render(<Shell />);
  await screen.findByText(/Rien de prévu/);
  expect(document.querySelector('.en-coach')).toBeNull();
  expect(screen.queryByRole('button', { name: /^Maintenant/ })).not.toBeInTheDocument();
});

test('a task due in less than 3 hours is named first, even when it is not a priority', async () => {
  await createTask({
    title: 'Devis',
    date: '2026-12-10',
    deadlineAt: new Date(2026, 11, 10, 17, 0).toISOString(),
  });
  render(<Shell />);
  expect(await screen.findByText(/Devis.*17 h|17 h.*Devis/)).toBeInTheDocument();
});
