import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { createHabit, createRoutine } from '../data/habits';
import { createTask, updateTask } from '../data/tasks';
import type { Routine, Task } from '../data/types';
import { patchRow } from '../data/write';
import { Timeline } from './Timeline';

const TODAY = '2026-12-10';
const TOMORROW = '2026-12-11';
const YESTERDAY = '2026-12-09';

beforeEach(async () => {
  await db.delete();
  await db.open();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 10, 15, 0)); // Thursday 10 December, 15:00
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function show(day: string, over: Partial<Parameters<typeof Timeline>[0]> = {}) {
  const props = {
    day,
    today: TODAY,
    onOpen: vi.fn<(t: Task) => void>(),
    onOpenHabit: vi.fn<(id: string) => void>(),
    onAddAt: vi.fn<(time: string) => void>(),
    onCheck: vi.fn<(t: Task) => void>(),
    ...over,
  };
  render(<Timeline {...props} />);
  return props;
}

const placed = async (title: string, date: string, time: string, estimateMin?: number) => {
  const t = await createTask({ title, date, time });
  if (estimateMin) await updateTask(t.id, { estimateMin });
  return t;
};

test('placed tasks are blocks named by their hours, in time order', async () => {
  await placed('Banque', TODAY, '16:00', 15);
  await placed('Rapport', TODAY, '09:00', 60);
  show(TODAY);
  const blocks = await screen.findAllByRole('button', { name: /, \d\d:\d\d à \d\d:\d\d$/ });
  expect(blocks.map((b) => b.getAttribute('aria-label'))).toEqual([
    'Rapport, 09:00 à 10:00',
    'Banque, 16:00 à 16:15',
  ]);
});

test('a block whose time is over and still open is late, and opens the check sheet', async () => {
  await placed('Rapport', TODAY, '09:00', 60);
  const props = show(TODAY);
  await userEvent.click(await screen.findByRole('button', { name: 'en retard : Rapport' }));
  expect(props.onCheck).toHaveBeenCalledWith(expect.objectContaining({ title: 'Rapport' }));
});

test('tasks with no hour wait in « À placer » and « Ce soir »', async () => {
  await createTask({ title: 'Courses', date: TODAY });
  await createTask({ title: 'Linge', date: TODAY, evening: true });
  show(TODAY);
  const free = await screen.findByRole('list', { name: 'À placer' });
  expect(within(free).getByRole('button', { name: 'Courses' })).toBeInTheDocument();
  const tonight = screen.getByRole('list', { name: 'Ce soir' });
  expect(within(tonight).getByRole('button', { name: 'Linge' })).toBeInTheDocument();
});

test('no band when nothing waits', async () => {
  await placed('Rapport', TODAY, '16:00');
  show(TODAY);
  await screen.findByRole('button', { name: 'Rapport, 16:00 à 16:30' });
  expect(screen.queryByRole('list', { name: 'À placer' })).toBeNull();
  expect(screen.queryByRole('list', { name: 'Ce soir' })).toBeNull();
});

async function morningRoutine() {
  const r = await createRoutine('Routine du matin');
  await patchRow<Routine>('routines', r.id, () => ({ reminderTime: '07:30' }));
  await createHabit({ name: 'Méditer', routineId: r.id, reminderTime: '07:30' });
  await createHabit({ name: 'Lire', routineId: r.id });
}

test('a routine at an hour shows its habits, checkable today only', async () => {
  await morningRoutine();
  show(TODAY);
  const routine = await screen.findByRole('group', { name: 'Routine du matin, 07:30' });
  expect(within(routine).getByRole('checkbox', { name: 'Fait : Méditer' })).toBeInTheDocument();
  expect(within(routine).getByRole('checkbox', { name: 'Fait : Lire' })).toBeInTheDocument();
  // Méditer's own hour is the routine's: it is not shown twice.
  expect(screen.getAllByText('Méditer')).toHaveLength(1);
});

test('tomorrow, a routine shows its habits without checks', async () => {
  await morningRoutine();
  show(TOMORROW);
  const routine = await screen.findByRole('group', { name: 'Routine du matin, 07:30' });
  expect(within(routine).queryByRole('checkbox')).toBeNull();
  expect(within(routine).getByText('Lire')).toBeInTheDocument();
});

test('the « maintenant » line shows on today only', async () => {
  await placed('Rapport', TODAY, '09:00');
  show(TODAY);
  expect(await screen.findByText('maintenant')).toBeInTheDocument();
});

test('no « maintenant » line on another day', async () => {
  await placed('Rapport', TOMORROW, '09:00');
  show(TOMORROW);
  await screen.findByRole('button', { name: 'Rapport, 09:00 à 09:30' });
  expect(screen.queryByText('maintenant')).toBeNull();
});

test('tapping an empty slot adds a task at that quarter hour', async () => {
  const props = show(TOMORROW);
  const grid = await screen.findByRole('list', { name: 'Timeline' });
  vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue({ top: 100 } as DOMRect);
  // The range starts at 07:00: 64 px per hour, so 128 px down is 09:00.
  fireEvent.click(grid, { clientY: 228 });
  expect(props.onAddAt).toHaveBeenCalledWith('09:00');
});

test('yesterday is read-only: no adding, no checking, no late button', async () => {
  await placed('Rapport', YESTERDAY, '09:00');
  const props = show(YESTERDAY);
  const block = await screen.findByRole('button', { name: 'Rapport, 09:00 à 09:30' });
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByRole('button', { name: /en retard/ })).toBeNull();
  const grid = screen.getByRole('list', { name: 'Timeline' });
  fireEvent.click(grid, { clientY: 228 });
  expect(props.onAddAt).not.toHaveBeenCalled();
  await userEvent.click(block);
  expect(props.onOpen).toHaveBeenCalled();
});

test('a focus session shows where it took place', async () => {
  await db.focusSessions.put({
    id: 'f1',
    userId: null,
    taskIds: [],
    plannedMin: 25,
    breakMin: 5,
    startedAt: new Date(2026, 11, 10, 9, 0).toISOString(),
    endsAt: new Date(2026, 11, 10, 9, 25).toISOString(),
    pausedAt: null,
    focusS: 25 * 60,
    status: 'done',
    outcomeNote: null,
    createdAt: new Date(2026, 11, 10, 9, 0).toISOString(),
    updatedAt: null,
    clientUpdatedAt: new Date(2026, 11, 10, 9, 0).toISOString(),
    deletedAt: null,
  });
  show(TODAY);
  expect(await screen.findByText('Focus 25 min')).toBeInTheDocument();
});
