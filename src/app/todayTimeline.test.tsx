import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { setPriority, createTask, updateTask } from '../data/tasks';
import { fakeDevice } from '../push/fakeDevice';
import { Shell } from './Shell';

const user = userEvent.setup();
const TODAY = '2026-12-10';
const TOMORROW = '2026-12-11';

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 10, 8, 0)); // Thursday 10 December
  fakeDevice({ iphone: false, standalone: false });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const toTimeline = () => user.click(screen.getByRole('radio', { name: 'Timeline' }));

test('the switch shows the timeline and is remembered', async () => {
  await createTask({ title: 'Rapport', date: TODAY, time: '09:00' });
  const { unmount } = render(<Shell />);
  await screen.findByRole('list', { name: 'Matin' });
  await toTimeline();
  expect(await screen.findByRole('button', { name: 'Rapport, 09:00 à 09:30' })).toBeInTheDocument();
  expect(screen.queryByRole('list', { name: 'Matin' })).toBeNull();
  unmount();
  render(<Shell />);
  expect(await screen.findByRole('button', { name: 'Rapport, 09:00 à 09:30' })).toBeInTheDocument();
});

test('« Jour suivant » shows tomorrow alone, without the priorities', async () => {
  const p = await createTask({ title: 'Dossier', date: TODAY });
  await setPriority(p.id, true);
  await createTask({ title: 'Courses', date: TOMORROW, time: '10:00' });
  render(<Shell />);
  await toTimeline();
  // Today, a priority with no hour shows twice: its card, and its chip in « À placer ».
  await screen.findAllByText('Dossier');
  await user.click(screen.getByRole('button', { name: 'Jour suivant' }));
  expect(await screen.findByRole('button', { name: 'Courses, 10:00 à 10:30' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Vendredi');
  expect(screen.queryByText('Dossier')).toBeNull();
  await user.click(screen.getByRole('button', { name: "Revenir à aujourd'hui" }));
  expect((await screen.findAllByText('Dossier')).length).toBeGreaterThan(0);
});

test("tomorrow's occurrence of a weekly task can be placed, and only that copy moves", async () => {
  const tpl = await createTask({ title: 'Sport', date: null });
  await updateTask(tpl.id, { recurrence: { freq: 'weekly', days: [5] } });
  render(<Shell />);
  await toTimeline();
  await user.click(screen.getByRole('button', { name: 'Jour suivant' }));
  const band = await screen.findByRole('list', { name: 'À placer' });
  expect(within(band).getByRole('button', { name: 'Sport' })).toBeInTheDocument();
  const copy = (await db.tasks.toArray()).find(
    (t) => t.templateId === tpl.id && t.date === TOMORROW,
  )!;
  await updateTask(copy.id, { time: '18:00' });
  expect((await db.tasks.get(tpl.id))!.time).toBeNull();
});

test('tapping 09:00 tomorrow adds a task tomorrow at 09:00', async () => {
  render(<Shell />);
  await toTimeline();
  await user.click(screen.getByRole('button', { name: 'Jour suivant' }));
  const grid = await screen.findByRole('list', { name: 'Timeline' });
  vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue({ top: 100 } as DOMRect);
  fireEvent.click(grid, { clientY: 228 });
  const input = await screen.findByRole('textbox', { name: 'Nouvelle tâche' });
  await user.type(input, 'Banque{Enter}');
  await vi.waitFor(async () => {
    const t = (await db.tasks.toArray()).find((x) => x.title === 'Banque');
    expect(t).toMatchObject({ date: TOMORROW, time: '09:00' });
  });
});

test('looking at a past day makes no copies of recurring tasks there', async () => {
  vi.setSystemTime(new Date(2026, 11, 1, 8, 0)); // the habit started last week
  const tpl = await createTask({ title: 'Sport', date: null });
  await updateTask(tpl.id, { recurrence: { freq: 'weekly', days: [3] } }); // Wednesdays
  vi.setSystemTime(new Date(2026, 11, 10, 8, 0));
  render(<Shell />);
  await toTimeline();
  await user.click(screen.getByRole('button', { name: 'Jour précédent' }));
  await screen.findByRole('list', { name: 'Timeline' });
  await new Promise((r) => setTimeout(r, 50));
  const copies = (await db.tasks.toArray()).filter((t) => t.templateId === tpl.id);
  expect(copies.map((t) => t.date)).not.toContain('2026-12-09');
});
