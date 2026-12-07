import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CATALOG } from '../../supabase/functions/_shared/coach.ts';
import { db } from '../data/db';
import { finishFocus, startFocus } from '../data/focus';
import { createTask, toggleTask } from '../data/tasks';
import { fakeDevice } from '../push/fakeDevice';
import { Shell } from './Shell';

const D = '2026-12-07'; // a Monday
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
  history.replaceState(null, '', '/');
});

async function openReview() {
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Bilan' }));
}

const ask = (title: string) => screen.findByRole('group', { name: `Que faire de « ${title} » ?` });
const task = async (title: string) => (await db.tasks.filter((t) => t.title === title).first())!;

test('the evening review shows the day and asks for every open task', async () => {
  const prio = await createTask({ title: 'Dossier', date: D, isPriority: true });
  await toggleTask(prio.id);
  await createTask({ title: 'Courses', date: D });
  const s = await startFocus(
    { taskIds: [prio.id], plannedMin: 25, breakMin: 5 },
    new Date(2026, 11, 7, 10, 0),
  );
  await finishFocus(s.id, { doneTaskIds: [], note: null });
  await openReview();
  expect(
    await screen.findByRole('heading', { name: 'Bilan · lundi 7 décembre' }),
  ).toBeInTheDocument();
  expect(
    await screen.findByText('Priorités 1/1 · Focus 25 min · Habitudes 0/0'),
  ).toBeInTheDocument();
  const coach = screen.getAllByRole('status').find((el) => el.classList.contains('en-coach'))!;
  expect(CATALOG.reviewMid).toContain(coach.textContent?.replace(/^Coach/, '').trim());
  expect(screen.getByRole('button', { name: 'À décider (1)' })).toBeInTheDocument();
  expect(await ask('Courses')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Valider le bilan' })).toBeDisabled();
  expect(screen.getByText('Encore 1 à décider')).toBeInTheDocument();
});

test('Reporter sends the task to tomorrow and validation records the day', async () => {
  const done = await createTask({ title: 'Dossier', date: D });
  await toggleTask(done.id);
  await createTask({ title: 'Courses', date: D });
  await openReview();
  await user.click(within(await ask('Courses')).getByRole('button', { name: /Reporter/ }));
  await vi.waitFor(async () =>
    expect(await task('Courses')).toMatchObject({ date: '2026-12-08', postponedCount: 1 }),
  );
  // A postponed task is still a task not done that day.
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  const validate = screen.getByRole('button', { name: 'Valider le bilan' });
  await vi.waitFor(() => expect(validate).toBeEnabled());
  await user.click(validate);
  await vi.waitFor(async () => expect(await db.dayReviews.count()).toBe(1));
  const review = (await db.dayReviews.toArray())[0];
  expect(review).toMatchObject({ date: D, plannedAt: null });
  expect(review.summary).toMatchObject({ percent: 50, done: 1, total: 2 });
  expect(await screen.findByText('Bilan validé')).toBeInTheDocument();
});

test('a task postponed in the review still counts after leaving the tab', async () => {
  const done = await createTask({ title: 'Dossier', date: D });
  await toggleTask(done.id);
  await createTask({ title: 'Courses', date: D });
  await openReview();
  await user.click(within(await ask('Courses')).getByRole('button', { name: /Reporter/ }));
  await vi.waitFor(async () => expect((await task('Courses')).date).toBe('2026-12-08'));
  await user.click(screen.getByRole('button', { name: "Aujourd'hui" }));
  await user.click(screen.getByRole('button', { name: 'Bilan' }));
  await screen.findByRole('heading', { name: 'Bilan · lundi 7 décembre' });
  await vi.waitFor(() =>
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50'),
  );
});

test('Replanifier offers tomorrow, another day or the inbox', async () => {
  await createTask({ title: 'Courses', date: D });
  await openReview();
  await user.click(within(await ask('Courses')).getByRole('button', { name: /Replanifier/ }));
  const sheet = await screen.findByRole('dialog', { name: 'Replanifier' });
  expect(within(sheet).getByRole('button', { name: 'Demain' })).toBeInTheDocument();
  expect(within(sheet).getByLabelText('Autre jour')).toBeInTheDocument();
  await user.click(within(sheet).getByRole('button', { name: 'À trier' }));
  await vi.waitFor(async () =>
    expect(await task('Courses')).toMatchObject({ date: null, postponedCount: 1 }),
  );
  await vi.waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Replanifier' })).not.toBeInTheDocument(),
  );
});

test('Abandonner drops the task', async () => {
  await createTask({ title: 'Courses', date: D });
  await openReview();
  await user.click(within(await ask('Courses')).getByRole('button', { name: /Abandonner/ }));
  await vi.waitFor(async () => expect((await task('Courses')).status).toBe('dropped'));
  await vi.waitFor(() =>
    expect(screen.getByRole('button', { name: 'Valider le bilan' })).toBeEnabled(),
  );
});

test("after midnight the review is still the evening's", async () => {
  await createTask({ title: 'Courses', date: D });
  vi.setSystemTime(new Date(2026, 11, 8, 0, 30));
  await openReview();
  expect(
    await screen.findByRole('heading', { name: 'Bilan · lundi 7 décembre' }),
  ).toBeInTheDocument();
  await user.click(within(await ask('Courses')).getByRole('button', { name: /Reporter/ }));
  await vi.waitFor(async () => expect((await task('Courses')).date).toBe('2026-12-08'));
});

test('yesterday first, then today', async () => {
  await createTask({ title: 'Du 7', date: D });
  await createTask({ title: 'Du 5', date: '2026-12-05' });
  vi.setSystemTime(new Date(2026, 11, 8, 9, 0));
  await openReview();
  expect(
    await screen.findByRole('heading', { name: "Bilan d'hier · lundi 7 décembre" }),
  ).toBeInTheDocument();
  const groups = await screen.findAllByRole('group', { name: /Que faire de/ });
  expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual([
    'Que faire de « Du 5 » ?',
    'Que faire de « Du 7 » ?',
  ]);
  await user.click(within(groups[0]).getByRole('button', { name: /Reporter/ }));
  await user.click(within(groups[1]).getByRole('button', { name: /Reporter/ }));
  await vi.waitFor(async () => expect((await task('Du 5')).date).toBe('2026-12-08'));
  // Every task decided: the screen stays on yesterday until it is validated.
  expect(
    screen.getByRole('heading', { name: "Bilan d'hier · lundi 7 décembre" }),
  ).toBeInTheDocument();
  const validate = screen.getByRole('button', { name: 'Valider le bilan' });
  await vi.waitFor(() => expect(validate).toBeEnabled());
  await user.click(validate);
  expect(await screen.findByText('Bilan validé')).toBeInTheDocument();
  expect((await db.dayReviews.toArray()).map((r) => r.date)).toEqual([D]);
  await user.click(screen.getByRole('button', { name: "Aujourd'hui" }));
  await user.click(screen.getByRole('button', { name: 'Bilan' }));
  expect(
    await screen.findByRole('heading', { name: 'Bilan · mardi 8 décembre' }),
  ).toBeInTheDocument();
});

test("in yesterday's review, Replanifier offers today instead of tomorrow", async () => {
  await createTask({ title: 'Du 7', date: D });
  vi.setSystemTime(new Date(2026, 11, 8, 9, 0));
  await openReview();
  await user.click(within(await ask('Du 7')).getByRole('button', { name: /Replanifier/ }));
  const sheet = await screen.findByRole('dialog', { name: 'Replanifier' });
  await user.click(within(sheet).getByRole('button', { name: "Aujourd'hui" }));
  await vi.waitFor(async () => expect((await task('Du 7')).date).toBe('2026-12-08'));
});

test("the Today banner opens yesterday's review", async () => {
  await createTask({ title: 'Du 7', date: D });
  vi.setSystemTime(new Date(2026, 11, 8, 9, 0));
  render(<Shell />);
  await user.click(
    await screen.findByRole('button', { name: "Bilan d'hier à terminer · 1 tâche à décider" }),
  );
  expect(
    await screen.findByRole('heading', { name: "Bilan d'hier · lundi 7 décembre" }),
  ).toBeInTheDocument();
});

test('a notification link opens the Bilan', async () => {
  history.replaceState(null, '', '/?review=1');
  render(<Shell />);
  expect(
    await screen.findByRole('heading', { name: 'Bilan · lundi 7 décembre' }),
  ).toBeInTheDocument();
  expect(location.search).toBe('');
});

test("after yesterday's review, today's review is one tap away", async () => {
  await createTask({ title: 'Du 7', date: D });
  await createTask({ title: 'Du 8', date: '2026-12-08' });
  vi.setSystemTime(new Date(2026, 11, 8, 21, 0));
  await openReview();
  await screen.findByRole('heading', { name: "Bilan d'hier · lundi 7 décembre" });
  await user.click(within(await ask('Du 7')).getByRole('button', { name: /Abandonner/ }));
  const validate = screen.getByRole('button', { name: 'Valider le bilan' });
  await vi.waitFor(() => expect(validate).toBeEnabled());
  await user.click(validate);
  await user.click(await screen.findByRole('button', { name: 'Faire le bilan du jour' }));
  expect(
    await screen.findByRole('heading', { name: 'Bilan · mardi 8 décembre' }),
  ).toBeInTheDocument();
  expect(await ask('Du 8')).toBeInTheDocument();
});
