import { render, screen } from '@testing-library/react';
import { db } from '../data/db';
import { createTask, updateTask } from '../data/tasks';
import { PRIORITY_LIMIT_TEXT } from './priorityNotice';
import { Shell } from './Shell';
import { TaskSheet } from './TaskSheet';

// How many push subscriptions the account has on the server (null: the server cannot be asked).
const subscriptions = vi.hoisted(() => ({ count: 1 as number | null }));

vi.mock('../auth/supabase', () => ({
  isConfigured: true,
  supabase: {
    from: () => ({
      select: async () =>
        subscriptions.count === null
          ? { count: null, error: { message: 'offline' } }
          : { count: subscriptions.count, error: null },
    }),
  },
}));

const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m);

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  subscriptions.count = 1;
  history.replaceState(null, '', '/');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at(10, 10));
});

afterEach(() => vi.useRealTimers());

const sheetOf = async (title: string, patch: Parameters<typeof updateTask>[1] = {}) => {
  const t = await createTask({ title, date: '2026-12-10' });
  await updateTask(t.id, patch);
  render(<TaskSheet task={(await db.tasks.get(t.id))!} onClose={() => {}} />);
};

test('the fourth priority is refused without saying that finishing one frees a place', () => {
  expect(PRIORITY_LIMIT_TEXT).not.toMatch(/Termine/);
  expect(PRIORITY_LIMIT_TEXT).toMatch(/Retire/);
});

test('a task with no reminder says « Pas de rappel »', async () => {
  await sheetOf('Sans heure');
  expect(await screen.findByText('Pas de rappel')).toBeInTheDocument();
});

test('with notifications on no device, the sheet says so instead of a next reminder', async () => {
  subscriptions.count = 0;
  await sheetOf('Dossier', { deadlineAt: at(10, 18).toISOString() });
  expect(
    await screen.findByText(/Pas de rappel : les notifications ne sont activées/),
  ).toBeVisible();
  expect(screen.queryByText(/Prochain rappel/)).not.toBeInTheDocument();
});

test('when the server cannot be asked, the next reminder is still shown', async () => {
  subscriptions.count = null;
  await sheetOf('Dossier', { deadlineAt: at(10, 18).toISOString() });
  expect(await screen.findByText(/Prochain rappel/)).toBeInTheDocument();
});

test('a deadline already passed, or at midnight, is pointed out', async () => {
  await sheetOf('Passée', { deadlineAt: at(9, 18).toISOString() });
  expect(await screen.findByText('Cette échéance est déjà passée.')).toBeInTheDocument();
  await sheetOf('Minuit', { deadlineAt: at(11, 0).toISOString() });
  expect(await screen.findByText(/Minuit, c'est déjà le jour suivant/)).toBeInTheDocument();
});

test('a notification whose task never reaches the device says so', async () => {
  history.replaceState(null, '', '/?task=absent');
  render(<Shell />);
  expect(
    await screen.findByText("Cette tâche n'est pas sur cet appareil.", {}, { timeout: 8000 }),
  ).toBeInTheDocument();
}, 12_000);
