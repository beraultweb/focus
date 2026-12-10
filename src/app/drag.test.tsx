import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { db } from '../data/db';
import { createTask, updateTask } from '../data/tasks';
import type { Task } from '../data/types';
import { Timeline } from './Timeline';

const DAY = '2026-12-11'; // tomorrow: no « maintenant » line, nothing late
const TODAY = '2026-12-10';

beforeEach(async () => {
  await db.delete();
  await db.open();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 10, 8, 0));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'elementFromPoint');
});

const onOpen = vi.fn<(t: Task) => void>();

async function setup(over: { estimateMin?: number; free?: boolean } = {}) {
  const t = await createTask({ title: 'Rapport', date: DAY, time: '09:00' });
  if (over.estimateMin) await updateTask(t.id, { estimateMin: over.estimateMin });
  if (over.free) await createTask({ title: 'Courses', date: DAY });
  render(
    <Timeline
      day={DAY}
      today={TODAY}
      onOpen={onOpen}
      onOpenHabit={() => {}}
      onAddAt={() => {}}
      onCheck={() => {}}
    />,
  );
  const open = await screen.findByRole('button', { name: /^Rapport, / });
  const block = open.closest('li')!;
  const grid = screen.getByRole('list', { name: 'Timeline' });
  // The range starts at 07:00 and the grid at y = 100: 09:00 is at y = 228.
  vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue({ top: 100, bottom: 1060 } as DOMRect);
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => grid,
  });
  return { t, block, grid, open };
}

const at = (y: number, pointerType = 'mouse') => ({
  clientX: 200,
  clientY: y,
  pointerType,
  pointerId: 1,
});
/** The long press is timed: fake the timers once the screen is shown. */
const pressTimers = () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(new Date(2026, 11, 10, 8, 0));
};
const real = async () => {
  vi.useRealTimers();
};
const timeOf = async (id: string) => (await db.tasks.get(id))!.time;

test('mouse: dragging a block one hour down places it an hour later', async () => {
  const { t, block } = await setup();
  fireEvent.pointerDown(block, at(240));
  fireEvent.pointerMove(window, at(270));
  fireEvent.pointerMove(window, at(304));
  await act(async () => {
    fireEvent.pointerUp(window, at(304));
  });
  await vi.waitFor(async () => expect(await timeOf(t.id)).toBe('10:00'));
});

test('mouse: a 3 px wobble is a click, not a drag', async () => {
  const { t, block, open } = await setup();
  fireEvent.pointerDown(block, at(240));
  fireEvent.pointerMove(window, at(243));
  fireEvent.pointerUp(window, at(243));
  fireEvent.click(open);
  expect(onOpen).toHaveBeenCalled();
  expect(await timeOf(t.id)).toBe('09:00');
});

test('touch: a still press of 300 ms lifts the block, then it follows the finger', async () => {
  const { t, block } = await setup();
  pressTimers();
  fireEvent.pointerDown(block, at(240, 'touch'));
  act(() => vi.advanceTimersByTime(300));
  expect(block).toHaveClass('app-tl-lifted');
  fireEvent.pointerMove(window, at(272, 'touch'));
  await act(async () => {
    fireEvent.pointerUp(window, at(272, 'touch'));
  });
  await real();
  await vi.waitFor(async () => expect(await timeOf(t.id)).toBe('09:30'));
});

test('touch: a quick swipe scrolls the page and writes nothing', async () => {
  const { t, block } = await setup();
  pressTimers();
  fireEvent.pointerDown(block, at(240, 'touch'));
  act(() => vi.advanceTimersByTime(100));
  fireEvent.pointerMove(window, at(260, 'touch'));
  act(() => vi.advanceTimersByTime(300));
  expect(block).not.toHaveClass('app-tl-lifted');
  fireEvent.pointerMove(window, at(320, 'touch'));
  fireEvent.pointerUp(window, at(320, 'touch'));
  await real();
  expect(await timeOf(t.id)).toBe('09:00');
});

test('the handle at the bottom of a block changes its duration', async () => {
  const { t, block } = await setup();
  const handle = within(block).getByRole('separator', { name: 'Durée : Rapport' });
  fireEvent.pointerDown(handle, at(260));
  fireEvent.pointerMove(window, at(292));
  await act(async () => {
    fireEvent.pointerUp(window, at(292));
  });
  await vi.waitFor(async () => expect((await db.tasks.get(t.id))!.estimateMin).toBe(60));
  expect(await timeOf(t.id)).toBe('09:00');
});

test('a chip from « À placer » dropped on the 11:00 line is placed at 11:00', async () => {
  await setup({ free: true });
  const chip = screen.getByRole('button', { name: 'Courses' });
  fireEvent.pointerDown(chip, at(20));
  fireEvent.pointerMove(window, at(200));
  fireEvent.pointerMove(window, at(356));
  await act(async () => {
    fireEvent.pointerUp(window, at(356));
  });
  const courses = (await db.tasks.toArray()).find((x) => x.title === 'Courses')!;
  await vi.waitFor(async () => expect(await timeOf(courses.id)).toBe('11:00'));
});

test('a block dropped on « À placer » loses its hour', async () => {
  const { t, block } = await setup({ free: true });
  const band = screen.getByRole('list', { name: 'À placer' });
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => band });
  fireEvent.pointerDown(block, at(240));
  fireEvent.pointerMove(window, at(60));
  await act(async () => {
    fireEvent.pointerUp(window, at(60));
  });
  await vi.waitFor(async () => expect(await timeOf(t.id)).toBeNull());
});

test('a drop outside the timeline changes nothing', async () => {
  const { t, block } = await setup();
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => document.body,
  });
  fireEvent.pointerDown(block, at(240));
  fireEvent.pointerMove(window, at(400));
  fireEvent.pointerUp(window, at(400));
  expect(await timeOf(t.id)).toBe('09:00');
});

test('iPhone: the page is held still by a touchmove listener set before any touch', async () => {
  const spy = vi.spyOn(window, 'addEventListener');
  const { block } = await setup();
  // iOS only honours preventDefault from a non-passive listener that was there when the finger landed.
  const early = spy.mock.calls.find(
    ([type, , opts]) =>
      (type as string) === 'touchmove' && (opts as AddEventListenerOptions)?.passive === false,
  );
  expect(early).toBeDefined();
  const listener = early![1] as (e: Event) => void;
  const still = new Event('touchmove', { cancelable: true });
  listener(still);
  expect(still.defaultPrevented).toBe(false);
  fireEvent.pointerDown(block, at(240));
  fireEvent.pointerMove(window, at(270));
  const lifted = new Event('touchmove', { cancelable: true });
  listener(lifted);
  expect(lifted.defaultPrevented).toBe(true);
  fireEvent.pointerUp(window, at(270));
});

test('a 15-minute block has no resize handle: a press on it moves it', async () => {
  await setup({ estimateMin: 15 });
  expect(screen.queryByRole('separator', { name: 'Durée : Rapport' })).toBeNull();
});
