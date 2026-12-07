import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CATALOG } from '../../supabase/functions/_shared/coach.ts';
import { db } from '../data/db';
import { createHabit } from '../data/habits';
import { createTask } from '../data/tasks';
import { fakeDevice } from '../push/fakeDevice';
import { PRIORITY_LIMIT_TEXT } from './priorityNotice';
import { Shell } from './Shell';

const D = '2026-12-07'; // a Monday
const T = '2026-12-08';
const user = userEvent.setup();

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 21, 0));
  fakeDevice({ iphone: false, standalone: false });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const task = async (title: string) => (await db.tasks.filter((t) => t.title === title).first())!;

/** Opens the Bilan tab and validates the day shown (nothing left to decide). */
async function validate() {
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Bilan' }));
  const button = await screen.findByRole('button', { name: 'Valider le bilan' });
  await vi.waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
}

test('after validating, tomorrow can be planned', async () => {
  await createTask({ title: 'Courses', date: D });
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Bilan' }));
  const ask = await screen.findByRole('group', { name: 'Que faire de « Courses » ?' });
  await user.click(within(ask).getByRole('button', { name: /Reporter/ }));
  const button = screen.getByRole('button', { name: 'Valider le bilan' });
  await vi.waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
  expect(
    await screen.findByRole('heading', { name: 'Demain · mardi 8 décembre' }),
  ).toBeInTheDocument();
  const list = await screen.findByRole('list', { name: 'Tâches' });
  expect(await within(list).findByText('Courses')).toBeInTheDocument();
});

test('a star makes a task tomorrow a priority, a fourth is refused', async () => {
  for (const title of ['A', 'B', 'C', 'D']) await createTask({ title, date: T });
  await validate();
  for (const title of ['A', 'B', 'C']) {
    await user.click(await screen.findByRole('button', { name: `Priorité : ${title}` }));
    await vi.waitFor(async () => expect((await task(title)).isPriority).toBe(true));
  }
  await user.click(await screen.findByRole('button', { name: 'Priorité : D' }));
  expect(await screen.findByText(PRIORITY_LIMIT_TEXT)).toBeInTheDocument();
  expect((await task('D')).isPriority).toBe(false);
  expect(screen.getByRole('button', { name: 'Priorité : A' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const prios = screen.getByRole('list', { name: 'Priorités' });
  expect(within(prios).getAllByRole('listitem')).toHaveLength(3);
});

test('a task from the inbox goes to tomorrow in one tap', async () => {
  await createTask({ title: 'Lire', date: null });
  await validate();
  await user.click(await screen.findByRole('button', { name: 'Prévoir demain : Lire' }));
  await vi.waitFor(async () => expect((await task('Lire')).date).toBe(T));
  const list = await screen.findByRole('list', { name: 'Tâches' });
  expect(await within(list).findByText('Lire')).toBeInTheDocument();
});

test('a new task is added to tomorrow', async () => {
  await validate();
  await user.type(await screen.findByRole('textbox', { name: 'Nouvelle tâche' }), 'Banque{Enter}');
  await vi.waitFor(async () => expect((await task('Banque'))?.date).toBe(T));
});

test('deadlines and habits of tomorrow are shown', async () => {
  await createTask({
    title: 'Rendre le dossier',
    date: '2026-12-10',
    deadlineAt: new Date(2026, 11, 8, 14, 0).toISOString(),
  });
  await createHabit({ name: 'Courir', days: [2] });
  await createHabit({ name: 'Yoga', days: [3] });
  await validate();
  const deadlines = await screen.findByRole('list', { name: 'Échéances' });
  expect(await within(deadlines).findByText(/Rendre le dossier/)).toBeInTheDocument();
  const habits = await screen.findByRole('list', { name: 'Habitudes' });
  expect(await within(habits).findByText('Courir')).toBeInTheDocument();
  expect(within(habits).queryByText('Yoga')).not.toBeInTheDocument();
});

test("C'est prêt records the plan and ends with the coach", async () => {
  await validate();
  await user.click(await screen.findByRole('button', { name: "C'est prêt" }));
  await vi.waitFor(async () => expect((await db.dayReviews.toArray())[0].plannedAt).not.toBeNull());
  expect(await screen.findByText('Demain est prêt.')).toBeInTheDocument();
  const coach = () =>
    screen.getAllByRole('status').find((el) => el.classList.contains('en-coach'))!;
  expect(CATALOG.reviewPlanned).toContain(
    coach()
      .textContent?.replace(/^Coach/, '')
      .trim(),
  );
  await user.click(screen.getByRole('button', { name: "Aujourd'hui" }));
  await user.click(screen.getByRole('button', { name: 'Bilan' }));
  expect(await screen.findByText('Demain est prêt.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: "C'est prêt" })).not.toBeInTheDocument();
});

test('the morning review plans today', async () => {
  await createTask({ title: 'Du 7', date: D });
  vi.setSystemTime(new Date(2026, 11, 8, 9, 0));
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Bilan' }));
  const ask = await screen.findByRole('group', { name: 'Que faire de « Du 7 » ?' });
  await user.click(within(ask).getByRole('button', { name: /Reporter/ }));
  const button = screen.getByRole('button', { name: 'Valider le bilan' });
  await vi.waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
  expect(
    await screen.findByRole('heading', { name: "Aujourd'hui · mardi 8 décembre" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /^Demain/ })).not.toBeInTheDocument();
});
