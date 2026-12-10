import {
  blockOf,
  dayRange,
  extendPlan,
  isLate,
  layoutBlocks,
  minToY,
  snap,
  toHHMM,
  toMin,
  yToMin,
} from './timeline';

test('hours and minutes', () => {
  expect(toMin('09:30')).toBe(570);
  expect(toHHMM(570)).toBe('09:30');
  expect(toHHMM(1425)).toBe('23:45');
});

test('times snap to the nearest quarter hour', () => {
  expect(snap(52)).toBe(45);
  expect(snap(53)).toBe(60);
  expect(snap(600)).toBe(600);
});

test('a block lasts its duration, 30 min without one, and never runs past midnight', () => {
  expect(blockOf({ time: '09:00', estimateMin: 60 })).toEqual({ startMin: 540, endMin: 600 });
  expect(blockOf({ time: '09:00', estimateMin: null })).toEqual({ startMin: 540, endMin: 570 });
  expect(blockOf({ time: '23:30', estimateMin: 60 }).endMin).toBe(1440);
});

test('the range goes from the end to the start of the quiet hours, in whole hours', () => {
  const s = { quietEnd: '07:30', quietStart: '22:00' };
  expect(dayRange(s, [])).toEqual({ startMin: 420, endMin: 1320 });
  expect(dayRange(s, [{ startMin: 360, endMin: 390 }])).toEqual({ startMin: 360, endMin: 1320 });
  expect(dayRange(s, [{ startMin: 1320, endMin: 1350 }]).endMin).toBe(1380);
  expect(dayRange({ quietEnd: '22:00', quietStart: '07:00' }, [])).toEqual({
    startMin: 0,
    endMin: 1440,
  });
});

test('minutes and pixels: one hour is 64 px from the top of the range', () => {
  const range = { startMin: 420, endMin: 1320 };
  expect(minToY(540, range)).toBe(128);
  expect(yToMin(128, range)).toBe(540);
});

test('overlapping blocks share the width, side by side', () => {
  const laid = layoutBlocks([
    { id: 'a', startMin: 540, endMin: 600 },
    { id: 'b', startMin: 570, endMin: 630 },
    { id: 'c', startMin: 660, endMin: 690 },
  ]);
  expect(laid.map((b) => [b.id, b.column, b.columns])).toEqual([
    ['a', 0, 2],
    ['b', 1, 2],
    ['c', 0, 1],
  ]);
});

test('« Encore 15 min » lengthens the task and pushes only the blocks it would overlap', () => {
  const plan = extendPlan(
    [
      { id: 'a', startMin: 540, endMin: 600 },
      { id: 'b', startMin: 600, endMin: 630 },
      { id: 'c', startMin: 630, endMin: 660 },
      { id: 'd', startMin: 780, endMin: 810 },
    ],
    'a',
  );
  expect(plan).toEqual({
    estimateMin: 75,
    moves: [
      { id: 'b', time: '10:15' },
      { id: 'c', time: '10:45' },
    ],
  });
});

test('« Encore 15 min » never pushes a task past 23:45', () => {
  const plan = extendPlan(
    [
      { id: 'a', startMin: 1380, endMin: 1420 },
      { id: 'b', startMin: 1420, endMin: 1440 },
    ],
    'a',
  );
  expect(plan.moves).toEqual([{ id: 'b', time: '23:45' }]);
});

test('a task is late once its block has ended and it is still open', () => {
  const t = { status: 'open', date: '2026-12-10', time: '09:00', estimateMin: 60 };
  expect(isLate(t, new Date(2026, 11, 10, 10, 1))).toBe(true);
  expect(isLate(t, new Date(2026, 11, 10, 9, 59))).toBe(false);
  expect(isLate({ ...t, status: 'done' }, new Date(2026, 11, 10, 10, 1))).toBe(false);
  expect(isLate({ ...t, time: null }, new Date(2026, 11, 10, 10, 1))).toBe(false);
});
