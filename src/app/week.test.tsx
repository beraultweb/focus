import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { createProject } from '../data/projects';
import { validateReview } from '../data/reviews';
import { createTask, toggleTask } from '../data/tasks';
import { closeWeek, setWeekOf } from '../data/weeks';
import { fakeDevice } from '../push/fakeDevice';
import { Shell } from './Shell';

const user = userEvent.setup();
const EMPTY = {
  percent: null,
  done: 0,
  total: 0,
  priorities: { done: 0, total: 0 },
  focusMin: 0,
  habits: { done: 0, total: 0 },
};

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 13, 21, 0)); // Sunday 13 December
  fakeDevice({ iphone: false, standalone: false });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function openWeek() {
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Bilan' }));
  await user.click(await screen.findByRole('radio', { name: 'Semaine' }));
}

test('the week shows each day, the totals and each project', async () => {
  const a = await createTask({ title: 'A', date: '2026-12-08', isPriority: true });
  await createTask({ title: 'B', date: '2026-12-08' });
  await toggleTask(a.id);
  await validateReview('2026-12-08', EMPTY);
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  const done = await createTask({ title: 'Logo', date: null, projectId: p.id });
  await toggleTask(done.id);
  await createTask({ title: 'Site', date: null, projectId: p.id });
  await openWeek();
  expect(await screen.findByRole('heading', { name: 'Ta semaine · 7 → 13 décembre' })).toBeTruthy();
  const days = await screen.findByRole('list', { name: 'Jours de la semaine' });
  expect(within(days).getByLabelText('Mardi 8 décembre : 50 %, bilan fait')).toBeInTheDocument();
  expect(within(days).getByLabelText('Lundi 7 décembre : rien de prévu')).toBeInTheDocument();
  expect(screen.getByText(/^Priorités 1\/1 · Focus 0 min/)).toBeInTheDocument();
  const projects = screen.getByRole('list', { name: 'Projets de la semaine' });
  expect(within(projects).getByText('Agence IA')).toBeInTheDocument();
  expect(within(projects).getByText('+1 faite · 50 %')).toBeInTheDocument();
});

test('on Sunday, the next week is prepared on the same screen', async () => {
  const left = await createTask({ title: 'Banque', date: null });
  await setWeekOf(left.id, '2026-12-07');
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  await createTask({ title: 'Site', date: null, projectId: p.id });
  await openWeek();
  expect(
    await screen.findByRole('heading', { name: 'Semaine prochaine · 14 → 20 décembre' }),
  ).toBeInTheDocument();
  const unfinished = screen.getByRole('list', { name: 'Pas finies' });
  expect(within(unfinished).getByText('Banque')).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: 'Cette semaine : Site' }));
  await vi.waitFor(async () =>
    expect((await db.tasks.filter((t) => t.title === 'Site').first())!.weekOf).toBe('2026-12-14'),
  );
  await user.click(screen.getByRole('button', { name: "C'est prêt" }));
  expect(await screen.findByText('Ta semaine est prête.')).toBeInTheDocument();
  expect((await db.tasks.get(left.id))!.weekOf).toBe('2026-12-14');
  expect(await db.weekReviews.count()).toBe(1);
});

test('« Retirer » and the ✕ take a task out of the week', async () => {
  const a = await createTask({ title: 'Banque', date: null });
  const b = await createTask({ title: 'Mutuelle', date: null });
  await setWeekOf(a.id, '2026-12-07');
  await setWeekOf(b.id, '2026-12-07');
  await openWeek();
  await user.click(await screen.findByRole('button', { name: 'Retirer de la semaine : Banque' }));
  await user.click(screen.getByRole('button', { name: 'Abandonner : Mutuelle' }));
  await vi.waitFor(async () => {
    expect((await db.tasks.get(a.id))!.weekOf).toBeNull();
    expect((await db.tasks.get(b.id))!.status).toBe('dropped');
  });
});

test('a week missed on Sunday is prepared as a catch-up during the week', async () => {
  vi.setSystemTime(new Date(2026, 11, 16, 21, 0)); // Wednesday 16 December
  await openWeek();
  expect(
    await screen.findByRole('heading', { name: 'Ta semaine · 7 → 13 décembre' }),
  ).toBeInTheDocument();
  expect(
    await screen.findByRole('heading', { name: 'Cette semaine · 14 → 20 décembre' }),
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Semaine suivante' }));
  expect(
    await screen.findByRole('heading', { name: 'Ta semaine · 14 → 20 décembre' }),
  ).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: "C'est prêt" })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Semaine suivante' })).toBeDisabled();
});

test("on Sunday the day's review, once ready, leads to the week", async () => {
  await validateReview('2026-12-13', EMPTY);
  await db.dayReviews.toCollection().modify({ plannedAt: '2026-12-13T21:00:00.000Z' });
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Bilan' }));
  await user.click(await screen.findByRole('button', { name: 'Préparer la semaine' }));
  expect(
    await screen.findByRole('heading', { name: 'Ta semaine · 7 → 13 décembre' }),
  ).toBeInTheDocument();
});

test('mid-week, the days still to come do not count yet', async () => {
  vi.setSystemTime(new Date(2026, 11, 16, 21, 0)); // Wednesday 16 December
  await closeWeek('2026-12-07', '2026-12-14');
  const done = await createTask({ title: 'Fait', date: '2026-12-15', isPriority: true });
  await toggleTask(done.id);
  await createTask({ title: 'Vendredi', date: '2026-12-18', isPriority: true });
  await openWeek();
  const days = await screen.findByRole('list', { name: 'Jours de la semaine' });
  expect(within(days).getByLabelText('Vendredi 18 décembre : à venir')).toBeInTheDocument();
  expect(screen.getByText(/^Priorités 1\/1 · /)).toBeInTheDocument();
});
