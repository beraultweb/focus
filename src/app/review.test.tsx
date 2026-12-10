import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CATALOG } from '../../supabase/functions/_shared/coach.ts';
import { db } from '../data/db';
import { finishFocus, startFocus } from '../data/focus';
import { createHabit } from '../data/habits';
import { createProject } from '../data/projects';
import { validateReview } from '../data/reviews';
import { createTask, toggleTask } from '../data/tasks';
import { fakeDevice } from '../push/fakeDevice';
import { PRIORITY_LIMIT_TEXT } from './priorityNotice';
import { setWeekOf } from '../data/weeks';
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
  history.replaceState(null, '', '/');
});

async function openReview() {
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Bilan' }));
}

const task = async (title: string) => (await db.tasks.filter((t) => t.title === title).first())!;
const coach = () => screen.getAllByRole('status').find((el) => el.classList.contains('en-coach'))!;
const coachSays = () =>
  coach()
    .textContent?.replace(/^Coach/, '')
    .trim();
const ready = () => screen.findByRole('button', { name: "C'est prêt" });
/** The coach's line about a project, under « Prochaines de tes projets ». */
const projectCoachSays = (name: string) =>
  screen
    .getAllByRole('status')
    .map((el) => el.textContent?.replace(/^Coach/, '').trim())
    .find((t) => t?.includes(name));

test('one screen: the day, what was done, and tomorrow with what is not finished', async () => {
  const prio = await createTask({ title: 'Dossier', date: D, isPriority: true });
  await toggleTask(prio.id);
  await createTask({ title: 'Courses', date: D });
  await createTask({ title: 'Vieille', date: '2026-12-05' });
  await createTask({ title: 'Banque', date: T });
  // Yesterday's review is done: the old task waits in today's.
  await validateReview('2026-12-06', {
    percent: null,
    done: 0,
    total: 0,
    priorities: { done: 0, total: 0 },
    focusMin: 0,
    habits: { done: 0, total: 0 },
  });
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
  expect(CATALOG.reviewMid).toContain(coachSays());
  await user.click(screen.getByRole('button', { name: "Fait aujourd'hui (1)" }));
  const done = screen.getByRole('list', { name: "Fait aujourd'hui" });
  expect(within(done).getByText('Dossier')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Demain · mardi 8 décembre' })).toBeInTheDocument();
  const list = screen.getByRole('list', { name: 'Demain' });
  expect(within(list).getByText('Banque')).toBeInTheDocument();
  const courses = within(list).getByRole('button', { name: /^Courses/ });
  expect(courses).toHaveTextContent('pas finie');
  expect(within(list).getByRole('button', { name: /^Vieille/ })).toHaveTextContent(
    'pas finie · samedi 5 décembre',
  );
  expect(await ready()).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Valider le bilan' })).not.toBeInTheDocument();
});

test("C'est prêt carries what is not finished and closes the day", async () => {
  const done = await createTask({ title: 'Dossier', date: D });
  await toggleTask(done.id);
  await createTask({ title: 'Courses', date: D });
  await openReview();
  await user.click(await ready());
  await vi.waitFor(async () =>
    expect(await task('Courses')).toMatchObject({ date: T, postponedCount: 1 }),
  );
  await vi.waitFor(async () => expect((await db.dayReviews.toArray())[0]?.plannedAt).toBeTruthy());
  const review = (await db.dayReviews.toArray())[0];
  expect(review.summary).toMatchObject({ percent: 50, done: 1, total: 2 });
  expect(await screen.findByText('Demain est prêt.')).toBeInTheDocument();
  expect(CATALOG.reviewPlanned).toContain(coachSays());
  // Leaving and coming back shows the closed day.
  await user.click(screen.getByRole('button', { name: "Aujourd'hui" }));
  await user.click(screen.getByRole('button', { name: 'Bilan' }));
  expect(await screen.findByText('Demain est prêt.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: "C'est prêt" })).not.toBeInTheDocument();
});

test('the cross drops a task that will not be done', async () => {
  await createTask({ title: 'Courses', date: D });
  await openReview();
  await user.click(await screen.findByRole('button', { name: 'Abandonner : Courses' }));
  await vi.waitFor(async () => expect((await task('Courses')).status).toBe('dropped'));
  await vi.waitFor(() =>
    expect(
      within(screen.getByRole('list', { name: 'Demain' })).queryByText('Courses'),
    ).not.toBeInTheDocument(),
  );
});

test('tapping a task not finished offers another day, and it still counts', async () => {
  const done = await createTask({ title: 'Dossier', date: D });
  await toggleTask(done.id);
  await createTask({ title: 'Courses', date: D });
  await openReview();
  await user.click(await screen.findByRole('button', { name: /^Courses/ }));
  const sheet = await screen.findByRole('dialog', { name: 'Replanifier' });
  expect(within(sheet).getByLabelText('Autre jour')).toBeInTheDocument();
  await user.click(within(sheet).getByRole('button', { name: 'À trier' }));
  await vi.waitFor(async () =>
    expect(await task('Courses')).toMatchObject({ date: null, postponedCount: 1 }),
  );
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  await user.click(await ready());
  await vi.waitFor(async () =>
    expect((await db.dayReviews.toArray())[0]?.summary.percent).toBe(50),
  );
  expect((await task('Courses')).date).toBeNull();
});

test('a star on a task not finished makes it a priority of tomorrow', async () => {
  await createTask({ title: 'Courses', date: D });
  await openReview();
  await user.click(await screen.findByRole('button', { name: 'Priorité : Courses' }));
  await vi.waitFor(async () =>
    expect(await task('Courses')).toMatchObject({ date: T, isPriority: true, postponedCount: 1 }),
  );
  await vi.waitFor(() =>
    expect(screen.getByRole('button', { name: 'Priorité : Courses' })).toHaveAttribute(
      'aria-pressed',
      'true',
    ),
  );
});

test('with three priorities tomorrow, the star is refused but the task moves', async () => {
  for (const title of ['A', 'B', 'C']) await createTask({ title, date: T, isPriority: true });
  await createTask({ title: 'Courses', date: D });
  await openReview();
  await user.click(await screen.findByRole('button', { name: 'Priorité : Courses' }));
  expect(await screen.findByText(PRIORITY_LIMIT_TEXT)).toBeInTheDocument();
  await vi.waitFor(async () =>
    expect(await task('Courses')).toMatchObject({ date: T, isPriority: false }),
  );
  expect(
    within(screen.getByRole('list', { name: 'Demain' })).getByText('Courses'),
  ).toBeInTheDocument();
});

test('tomorrow is planned on the same screen', async () => {
  await createTask({ title: 'Lire', date: null });
  await createTask({
    title: 'Rendre le dossier',
    date: '2026-12-10',
    deadlineAt: new Date(2026, 11, 8, 14, 0).toISOString(),
  });
  await createHabit({ name: 'Courir', days: [2] });
  await createHabit({ name: 'Yoga', days: [3] });
  await openReview();
  await user.type(await screen.findByRole('textbox', { name: 'Nouvelle tâche' }), 'Banque{Enter}');
  await vi.waitFor(async () => expect((await task('Banque'))?.date).toBe(T));
  await user.click(screen.getByRole('button', { name: 'Depuis À trier (1)' }));
  await user.click(screen.getByRole('button', { name: 'Prévoir demain : Lire' }));
  await vi.waitFor(async () => expect((await task('Lire')).date).toBe(T));
  const list = screen.getByRole('list', { name: 'Demain' });
  expect(await within(list).findByText('Lire')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Échéances (1)' }));
  expect(
    within(screen.getByRole('list', { name: 'Échéances' })).getByText(/Rendre le dossier/),
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Habitudes (1)' }));
  const habits = screen.getByRole('list', { name: 'Habitudes' });
  expect(within(habits).getByText('Courir')).toBeInTheDocument();
  expect(within(habits).queryByText('Yoga')).not.toBeInTheDocument();
});

test("after midnight the review is still the evening's", async () => {
  await createTask({ title: 'Courses', date: D });
  vi.setSystemTime(new Date(2026, 11, 8, 0, 30));
  await openReview();
  expect(
    await screen.findByRole('heading', { name: 'Bilan · lundi 7 décembre' }),
  ).toBeInTheDocument();
  await user.click(await ready());
  await vi.waitFor(async () => expect((await task('Courses')).date).toBe(T));
});

test('yesterday in the morning plans today, then today is one tap away', async () => {
  await createTask({ title: 'Du 7', date: D });
  await createTask({ title: 'Du 5', date: '2026-12-05' });
  vi.setSystemTime(new Date(2026, 11, 8, 9, 0));
  await openReview();
  expect(
    await screen.findByRole('heading', { name: "Bilan d'hier · lundi 7 décembre" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('heading', { name: "Aujourd'hui · mardi 8 décembre" }),
  ).toBeInTheDocument();
  const list = screen.getByRole('list', { name: "Aujourd'hui" });
  expect(
    within(list)
      .getAllByRole('button', { name: /^Du / })
      .map((b) => b.textContent),
  ).toEqual(['Du 5pas finie · samedi 5 décembre', 'Du 7pas finie']);
  await user.click(await ready());
  await vi.waitFor(async () => expect((await task('Du 5')).date).toBe(T));
  expect(await screen.findByText("Aujourd'hui est prêt.")).toBeInTheDocument();
  expect((await db.dayReviews.toArray()).map((r) => r.date)).toEqual([D]);
  await user.click(screen.getByRole('button', { name: 'Faire le bilan du jour' }));
  expect(
    await screen.findByRole('heading', { name: 'Bilan · mardi 8 décembre' }),
  ).toBeInTheDocument();
  expect(within(screen.getByRole('list', { name: 'Demain' })).getByText('Du 7')).toBeTruthy();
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

test('a review validated elsewhere keeps its summary when tomorrow is planned', async () => {
  await createTask({ title: 'Courses', date: D });
  await validateReview(D, {
    percent: 0,
    done: 0,
    total: 1,
    priorities: { done: 0, total: 0 },
    focusMin: 0,
    habits: { done: 0, total: 0 },
  });
  await openReview();
  expect(await screen.findByRole('list', { name: 'Demain' })).toBeInTheDocument();
  await user.click(await ready());
  await vi.waitFor(async () => expect((await db.dayReviews.toArray())[0].plannedAt).toBeTruthy());
  expect((await db.dayReviews.toArray())[0].summary.percent).toBe(0);
  expect((await task('Courses')).date).toBe(T);
});

test("the review offers each active project's next two tasks for tomorrow", async () => {
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  for (const title of ['Logo', 'Site', 'Devis']) {
    await createTask({ title, date: null, projectId: p.id });
  }
  const done = await createProject({ name: 'Ancien', targetDate: null });
  await createTask({ title: 'Archives', date: null, projectId: done.id });
  await db.projects.update(done.id, { status: 'done' });
  await openReview();
  const list = await screen.findByRole('list', { name: 'Agence IA' });
  expect(within(list).getByText('Logo')).toBeInTheDocument();
  expect(within(list).getByText('Site')).toBeInTheDocument();
  expect(within(list).queryByText('Devis')).not.toBeInTheDocument();
  expect(screen.queryByText('Archives')).not.toBeInTheDocument();
  const idle = CATALOG.projectIdle.map((v) => v.replace('{title}', 'Agence IA'));
  expect(idle).toContain(projectCoachSays('Agence IA'));
  await user.click(within(list).getByRole('button', { name: 'Prévoir demain : Logo' }));
  await vi.waitFor(async () => expect((await task('Logo')).date).toBe(T));
  expect(await within(list).findByText('Devis')).toBeInTheDocument();
  const tomorrow = screen.getByRole('list', { name: 'Demain' });
  expect(within(tomorrow).getByText('Logo')).toBeInTheDocument();
  await vi.waitFor(() => expect(idle).not.toContain(projectCoachSays('Agence IA')));
});

test('with something planned, the coach counts what is left before the target date', async () => {
  const p = await createProject({ name: 'Mémoire', targetDate: '2026-12-20' });
  await createTask({ title: 'Plan', date: '2026-12-10', projectId: p.id });
  await createTask({ title: 'Intro', date: null, projectId: p.id });
  await openReview();
  expect(await screen.findByRole('list', { name: 'Mémoire' })).toBeInTheDocument();
  const said = CATALOG.projectTarget.map((v) =>
    v.replace('{title}', 'Mémoire').replace('{left}', '2 tâches').replace('{days}', '12 jours'),
  );
  expect(said).toContain(projectCoachSays('Mémoire'));
});

test("on Sunday, next week's tasks come first when planning Monday, and only once", async () => {
  vi.setSystemTime(new Date(2026, 11, 13, 21, 0)); // Sunday 13 December
  const p = await createProject({ name: 'Agence IA', targetDate: null });
  const site = await createTask({ title: 'Site', date: null, projectId: p.id });
  await createTask({ title: 'Logo', date: null, projectId: p.id });
  await setWeekOf(site.id, '2026-12-14');
  await openReview();
  const week = await screen.findByRole('list', { name: 'Cette semaine' });
  expect(within(week).getByText('Site')).toBeInTheDocument();
  const project = screen.getByRole('list', { name: 'Agence IA' });
  expect(within(project).queryByText('Site')).not.toBeInTheDocument();
  expect(within(project).getByText('Logo')).toBeInTheDocument();
  await user.click(within(week).getByRole('button', { name: 'Prévoir demain : Site' }));
  await vi.waitFor(async () => expect((await task('Site')).date).toBe('2026-12-14'));
});
