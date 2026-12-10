import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { completeTask, createTask, updateTask } from '../data/tasks';
import { fakeDevice } from '../push/fakeDevice';
import { CheckSheet } from './CheckSheet';
import { Shell } from './Shell';

const TODAY = '2026-12-10';

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 10, 10, 5));
  fakeDevice({ iphone: false, standalone: false });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  history.replaceState(null, '', '/');
});

async function lateReport() {
  const t = await createTask({ title: 'Rapport', date: TODAY, time: '09:00' });
  await updateTask(t.id, { estimateMin: 60 });
  return t;
}

async function openSheet(id: string) {
  const onClose = vi.fn();
  render(<CheckSheet taskId={id} onClose={onClose} />);
  const sheet = await screen.findByRole('dialog', { name: 'Où en est cette tâche ?' });
  return { sheet, onClose };
}

test('it says which task and when it was planned', async () => {
  const t = await lateReport();
  const { sheet } = await openSheet(t.id);
  expect(await within(sheet).findByText('Rapport · prévu 09:00–10:00')).toBeInTheDocument();
  expect(within(sheet).getByText('Pas encore cochée.')).toBeInTheDocument();
});

test('« Finie » checks the task and closes', async () => {
  const t = await lateReport();
  const { sheet, onClose } = await openSheet(t.id);
  await userEvent.click(await within(sheet).findByRole('button', { name: 'Finie' }));
  await vi.waitFor(async () => expect((await db.tasks.get(t.id))!.status).toBe('done'));
  expect(onClose).toHaveBeenCalled();
});

test('« Encore 15 min » makes the block 15 minutes longer', async () => {
  const t = await lateReport();
  const { sheet, onClose } = await openSheet(t.id);
  await userEvent.click(await within(sheet).findByRole('button', { name: 'Encore 15 min' }));
  await vi.waitFor(async () => expect((await db.tasks.get(t.id))!.estimateMin).toBe(75));
  expect(onClose).toHaveBeenCalled();
});

test("« Plus tard aujourd'hui » takes the hour away", async () => {
  const t = await lateReport();
  const { sheet, onClose } = await openSheet(t.id);
  await userEvent.click(
    await within(sheet).findByRole('button', { name: "Plus tard aujourd'hui" }),
  );
  await vi.waitFor(async () =>
    expect(await db.tasks.get(t.id)).toMatchObject({ date: TODAY, time: null }),
  );
  expect(onClose).toHaveBeenCalled();
});

test('« Demain » moves it to tomorrow, without an hour', async () => {
  const t = await lateReport();
  const { sheet, onClose } = await openSheet(t.id);
  await userEvent.click(await within(sheet).findByRole('button', { name: 'Demain' }));
  await vi.waitFor(async () =>
    expect(await db.tasks.get(t.id)).toMatchObject({ date: '2026-12-11', time: null }),
  );
  expect(onClose).toHaveBeenCalled();
});

test('a task already done needs nothing, and the sheet closes by itself', async () => {
  const t = await lateReport();
  await completeTask(t.id);
  const { sheet, onClose } = await openSheet(t.id);
  expect(await within(sheet).findByText("C'est déjà réglé.")).toBeInTheDocument();
  expect(within(sheet).queryByRole('button', { name: 'Finie' })).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(onClose).toHaveBeenCalled(), { timeout: 2500 });
});

test('a notification link ?check= opens the sheet and is cleaned from the address', async () => {
  const t = await lateReport();
  history.replaceState(null, '', `/?check=${t.id}`);
  render(<Shell />);
  expect(
    await screen.findByRole('dialog', { name: 'Où en est cette tâche ?' }),
  ).toBeInTheDocument();
  expect(location.search).toBe('');
});

test('the late button of a block opens the sheet', async () => {
  localStorage.setItem('focus.todayView', 'Timeline');
  await lateReport();
  render(<Shell />);
  await userEvent.click(await screen.findByRole('button', { name: 'en retard : Rapport' }));
  expect(
    await screen.findByRole('dialog', { name: 'Où en est cette tâche ?' }),
  ).toBeInTheDocument();
});

test('a task not yet on the device is waited for, not called settled', async () => {
  const t = await lateReport();
  const row = (await db.tasks.get(t.id))!;
  await db.tasks.delete(t.id);
  const onClose = vi.fn();
  render(<CheckSheet taskId={t.id} onClose={onClose} />);
  await new Promise((r) => setTimeout(r, 100));
  expect(screen.queryByText("C'est déjà réglé.")).toBeNull();
  await db.tasks.put(row); // the pull brings it
  expect(await screen.findByText('Rapport · prévu 09:00–10:00')).toBeInTheDocument();
  expect(onClose).not.toHaveBeenCalled();
});
