import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CATALOG } from '../../supabase/functions/_shared/coach.ts';
import { db } from '../data/db';
import { finishFocus, startFocus } from '../data/focus';
import { getSettings } from '../data/settings';
import { createTask } from '../data/tasks';
import { shortcutNav } from '../focus/shortcut';
import { isAppleMobile } from '../push/device';
import { fakeDevice } from '../push/fakeDevice';
import { Shell } from './Shell';

const D = '2026-12-07';
const at = (hh: number, mm: number, ss = 0) => new Date(2026, 11, 7, hh, mm, ss);
const user = userEvent.setup();

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at(10, 0));
  fakeDevice({ iphone: false, standalone: false });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function openFocusTab() {
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Focus' }));
  return screen.findByRole('button', { name: 'Lancer' });
}

const session = async () => (await db.focusSessions.toArray())[0];

test('launching a session on the first priority shows the timer and the coach', async () => {
  await createTask({ title: 'Dossier', date: D, isPriority: true });
  await createTask({ title: 'Courses', date: D });
  const launch = await openFocusTab();
  expect(await screen.findByRole('button', { name: 'Dossier' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(screen.getByRole('button', { name: 'Courses' })).toHaveAttribute('aria-pressed', 'false');
  await user.click(launch);
  expect(await screen.findByRole('timer')).toHaveTextContent('25:00');
  const timer = screen.getByRole('region', { name: 'Session focus' });
  expect(await within(timer).findByText('Dossier')).toBeInTheDocument();
  const coach = screen.getAllByRole('status').find((el) => el.classList.contains('en-coach'))!;
  expect(CATALOG.focusStart).toContain(coach.textContent?.replace(/^Coach/, '').trim());
  expect(await session()).toMatchObject({ plannedMin: 25, breakMin: 5, status: 'running' });
});

test('on an iPhone the Shortcut opens with the minutes', async () => {
  fakeDevice({ iphone: true, standalone: true });
  const open = vi.spyOn(shortcutNav, 'open').mockImplementation(() => {});
  await createTask({ title: 'Dossier', date: D, isPriority: true });
  await user.click(await openFocusTab());
  await screen.findByRole('timer');
  expect(open).toHaveBeenCalledWith('shortcuts://run-shortcut?name=Focus&input=text&text=25');
});

test('on a computer no Shortcut opens', async () => {
  const open = vi.spyOn(shortcutNav, 'open').mockImplementation(() => {});
  await createTask({ title: 'Dossier', date: D, isPriority: true });
  await user.click(await openFocusTab());
  await screen.findByRole('timer');
  expect(open).not.toHaveBeenCalled();
});

test('an iPad counts as an Apple mobile, a Mac does not', () => {
  fakeDevice({ iphone: false, standalone: false });
  expect(isAppleMobile()).toBe(false);
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  Object.defineProperty(navigator, 'platform', { value: 'MacIntel', configurable: true });
  expect(isAppleMobile()).toBe(true);
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
  expect(isAppleMobile()).toBe(false);
});

test('a custom duration is used and remembered', async () => {
  await createTask({ title: 'Dossier', date: D, isPriority: true });
  const launch = await openFocusTab();
  await user.click(screen.getByRole('radio', { name: 'Perso' }));
  const focus = screen.getByRole('spinbutton', { name: 'Focus (min)' });
  const rest = screen.getByRole('spinbutton', { name: 'Pause (min)' });
  expect(focus).toHaveValue(40);
  expect(rest).toHaveValue(8);
  await user.clear(focus);
  await user.type(focus, '35');
  await user.clear(rest);
  await user.type(rest, '0');
  await user.click(launch);
  await screen.findByRole('timer');
  expect(await session()).toMatchObject({ plannedMin: 35, breakMin: 0 });
  expect(await getSettings()).toMatchObject({ customFocusMin: 35, customBreakMin: 0 });
  expect(localStorage.getItem('focus.lastPreset')).toBe('perso');
});

test('pause then the timer resumes by itself after 5 minutes', async () => {
  await createTask({ title: 'Dossier', date: D, isPriority: true });
  await user.click(await openFocusTab());
  await screen.findByRole('timer');
  vi.setSystemTime(at(10, 5));
  await user.click(screen.getByRole('button', { name: 'Pause' }));
  expect(await screen.findByText(/Reprise dans [45]:\d\d/)).toBeInTheDocument();
  expect((await session()).status).toBe('paused');
  vi.setSystemTime(at(10, 10, 1));
  expect(await screen.findByRole('button', { name: 'Pause' }, { timeout: 3000 })).toBeVisible();
  await vi.waitFor(async () => expect((await session()).status).toBe('running'));
  expect((await session()).endsAt).toBe(at(10, 30).toISOString());
});

test('stopping on an iPhone turns the Concentration mode off', async () => {
  fakeDevice({ iphone: true, standalone: true });
  const open = vi.spyOn(shortcutNav, 'open').mockImplementation(() => {});
  await createTask({ title: 'Dossier', date: D, isPriority: true });
  await user.click(await openFocusTab());
  await screen.findByRole('timer');
  vi.setSystemTime(at(10, 7));
  await user.click(screen.getByRole('button', { name: 'Arrêter' }));
  await vi.waitFor(() =>
    expect(open).toHaveBeenLastCalledWith('shortcuts://run-shortcut?name=Focus&input=text&text=0'),
  );
  expect(await screen.findByRole('button', { name: 'Lancer' })).toBeInTheDocument();
  expect(await session()).toMatchObject({ status: 'stopped', focusS: 420 });
});

test("when the time is up, « Qu'as-tu accompli ? » ticks the tasks done", async () => {
  const a = await createTask({ title: 'Dossier', date: D, isPriority: true });
  const b = await createTask({ title: 'Courses', date: D });
  const launch = await openFocusTab();
  await user.click(await screen.findByRole('button', { name: 'Courses' }));
  await user.click(launch);
  expect(await screen.findByText('Dossier + 1')).toBeInTheDocument();
  vi.setSystemTime(at(10, 25, 1));
  const sheet = await screen.findByRole(
    'dialog',
    { name: "Qu'as-tu accompli ?" },
    { timeout: 3000 },
  );
  await user.click(await within(sheet).findByRole('checkbox', { name: 'Dossier' }));
  await user.type(within(sheet).getByRole('textbox', { name: 'Note' }), 'Partie 1 finie');
  await user.click(within(sheet).getByRole('button', { name: 'Valider' }));
  await vi.waitFor(async () => expect((await db.tasks.get(a.id))!.status).toBe('done'));
  expect((await db.tasks.get(b.id))!.status).toBe('open');
  expect(await session()).toMatchObject({ status: 'done', outcomeNote: 'Partie 1 finie' });
  await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

test('the Today button opens Focus with the priority selected', async () => {
  await createTask({ title: 'Courses', date: D });
  await createTask({ title: 'Dossier', date: D, isPriority: true });
  render(<Shell />);
  await user.click(await screen.findByRole('button', { name: 'Lancer un focus' }));
  expect(await screen.findByRole('button', { name: 'Dossier' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(screen.getByRole('button', { name: 'Focus' })).toHaveAttribute('aria-current', 'page');
});

test('a focus notification link opens the Focus tab', async () => {
  history.replaceState(null, '', '/?focus=1');
  render(<Shell />);
  expect(await screen.findByRole('button', { name: 'Lancer' })).toBeInTheDocument();
  expect(location.search).toBe('');
});

test("today's focus minutes are shown, and the Today button follows the session", async () => {
  const t = await createTask({ title: 'Dossier', date: D, isPriority: true });
  vi.setSystemTime(at(9, 0));
  const s = await startFocus({ taskIds: [t.id], plannedMin: 25, breakMin: 5 }, at(9, 0));
  await finishFocus(s.id, { doneTaskIds: [], note: null });
  vi.setSystemTime(at(10, 0));
  await startFocus({ taskIds: [t.id], plannedMin: 50, breakMin: 10 }, at(9, 50));
  render(<Shell />);
  expect(await screen.findByRole('button', { name: 'Focus · 40 min' })).toBeInTheDocument();
  await act(async () => {
    await user.click(screen.getByRole('button', { name: 'Focus · 40 min' }));
  });
  await user.click(screen.getByRole('button', { name: 'Arrêter' }));
  expect(await screen.findByText("Aujourd'hui : 35 min de focus")).toBeInTheDocument();
});

test('at the end of the break, « Encore une session ? » starts the same one again', async () => {
  await createTask({ title: 'Dossier', date: D, isPriority: true });
  await user.click(await openFocusTab());
  await screen.findByRole('timer');
  vi.setSystemTime(at(10, 25, 1));
  const sheet = await screen.findByRole(
    'dialog',
    { name: "Qu'as-tu accompli ?" },
    { timeout: 3000 },
  );
  await user.click(within(sheet).getByRole('button', { name: 'Passer' }));
  vi.setSystemTime(at(10, 30, 1));
  expect(
    await screen.findByText('Encore une session ?', {}, { timeout: 3000 }),
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Relancer' }));
  expect(await screen.findByRole('button', { name: 'Pause' })).toBeInTheDocument();
  const all = await db.focusSessions.orderBy('startedAt').toArray();
  expect(all.map((s) => s.status)).toEqual(['done', 'running']);
  expect(all[1]).toMatchObject({ plannedMin: 25, breakMin: 5, taskIds: all[0].taskIds });
});

test("yesterday's unfinished tasks can be chosen too, after today's", async () => {
  await createTask({ title: 'Rapport', date: '2026-12-06' });
  await createTask({ title: 'Dossier', date: D, isPriority: true });
  await openFocusTab();
  const list = await screen.findByRole('list', { name: 'Tâches à faire' });
  await vi.waitFor(() =>
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Dossier', 'Rapport']),
  );
});

async function doneSession(startH: number, startM: number) {
  const t = await createTask({ title: 'Dossier', date: D, isPriority: true });
  vi.setSystemTime(at(startH, startM));
  const s = await startFocus({ taskIds: [t.id], plannedMin: 25, breakMin: 5 }, at(startH, startM));
  await finishFocus(s.id, { doneTaskIds: [], note: null });
  return s;
}

test('opening the app from « Pause finie » offers another session, and Terminer is remembered', async () => {
  await doneSession(9, 30);
  vi.setSystemTime(at(10, 2));
  history.replaceState(null, '', '/?focus=1');
  const { unmount } = render(<Shell />);
  expect(await screen.findByText('Encore une session ?')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Terminer' }));
  expect(await screen.findByRole('button', { name: 'Lancer' })).toBeInTheDocument();
  unmount();
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Focus' }));
  expect(await screen.findByRole('button', { name: 'Lancer' })).toBeInTheDocument();
  expect(screen.queryByText('Encore une session ?')).toBeNull();
});

test('a session that ended long ago offers nothing', async () => {
  await doneSession(7, 0);
  vi.setSystemTime(at(10, 0));
  await openFocusTab();
  expect(screen.queryByText('Encore une session ?')).toBeNull();
});

test('during the break, Relancer starts the next session at once', async () => {
  await doneSession(9, 33);
  vi.setSystemTime(at(10, 0));
  render(<Shell />);
  await user.click(screen.getByRole('button', { name: 'Focus' }));
  await user.click(await screen.findByRole('button', { name: 'Relancer' }));
  expect(await screen.findByRole('button', { name: 'Pause' })).toBeInTheDocument();
  const all = await db.focusSessions.orderBy('startedAt').toArray();
  expect(all.map((s) => s.status)).toEqual(['done', 'running']);
});

test("the app opens on « Qu'as-tu accompli ? » when the focus time ended while it was closed", async () => {
  const t = await createTask({ title: 'Dossier', date: D, isPriority: true });
  await startFocus({ taskIds: [t.id], plannedMin: 25, breakMin: 5 }, at(9, 33));
  render(<Shell />);
  expect(await screen.findByRole('dialog', { name: "Qu'as-tu accompli ?" })).toBeInTheDocument();
});

test("with no break, « Qu'as-tu accompli ? » has no « Pause » timer at 0:00 behind it", async () => {
  const t = await createTask({ title: 'Dossier', date: D, isPriority: true });
  await startFocus({ taskIds: [t.id], plannedMin: 25, breakMin: 0 }, at(9, 30));
  render(<Shell />);
  expect(await screen.findByRole('dialog', { name: "Qu'as-tu accompli ?" })).toBeInTheDocument();
  expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  expect(screen.queryByText('Pause')).not.toBeInTheDocument();
});
