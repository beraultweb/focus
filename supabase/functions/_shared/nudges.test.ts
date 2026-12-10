import {
  coachCap,
  missedHabits,
  sleepyTask,
  staleTasks,
  type NHabit,
  type NLog,
  type NRoutine,
  type NTask,
} from './nudges.ts';
import { daysBetween, formatMinutes, zonedInstant } from './time.ts';

const TZ = 'Europe/Paris';
const TODAY = '2026-12-10'; // a Thursday
const NOW = zonedInstant(TODAY, '09:00', TZ);
const inHours = (h: number) => new Date(NOW.getTime() + h * 3_600_000).toISOString();

function task(p: Partial<NTask> = {}): NTask {
  return {
    id: 't1',
    title: 'Rapport',
    date: TODAY,
    time: null,
    estimateMin: null,
    deadlineAt: null,
    status: 'open',
    deletedAt: null,
    templateId: null,
    recurrence: null,
    plannedOn: TODAY,
    postponedCount: 0,
    isPriority: false,
    createdAt: '2026-11-01T09:00:00Z',
    ...p,
  };
}

function habit(p: Partial<NHabit> = {}): NHabit {
  return {
    id: 'h1',
    name: 'Lire',
    days: [],
    routineId: null,
    archived: false,
    deletedAt: null,
    createdAt: '2026-11-01T09:00:00Z',
    reminderTime: null,
    ...p,
  };
}

const log = (habitId: string, date: string): NLog => ({ habitId, date, deletedAt: null });

test('time helpers', () => {
  expect(daysBetween('2026-12-01', TODAY)).toBe(9);
  expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2); // across the clock change
  expect(formatMinutes(40)).toBe('40 min');
  expect(formatMinutes(75)).toBe('1 h 15');
  expect(formatMinutes(120)).toBe('2 h');
});

describe('staleTasks', () => {
  test('a week since its first planned day is level 1; long or often pushed back is level 2', () => {
    expect(staleTasks([task({ plannedOn: '2026-12-03' })], TODAY, NOW, 'normal')).toEqual([
      expect.objectContaining({ days: 7, level: 1 }),
    ]);
    expect(staleTasks([task({ plannedOn: '2026-12-06' })], TODAY, NOW, 'normal')).toEqual([]);
    const pushed = staleTasks(
      [task({ plannedOn: '2026-12-01', postponedCount: 5 })],
      TODAY,
      NOW,
      'normal',
    );
    expect(pushed[0].level).toBe(2);
    expect(
      staleTasks([task({ plannedOn: '2026-12-05', postponedCount: 3 })], TODAY, NOW, 'normal'),
    ).toHaveLength(1);
  });

  test('created long ago but first planned for today: not stale', () => {
    const t = task({ createdAt: '2026-12-01T09:00:00Z', date: TODAY, plannedOn: TODAY });
    expect(staleTasks([t], TODAY, NOW, 'kick')).toEqual([]);
  });

  test('a deadline more than two days away leaves it alone; a close one puts it first', () => {
    const far = task({ id: 'far', plannedOn: '2026-11-20', deadlineAt: inHours(72) });
    const close = task({ id: 'close', plannedOn: '2026-12-02', deadlineAt: inHours(24) });
    const old = task({ id: 'old', plannedOn: '2026-11-01', postponedCount: 9 });
    expect(staleTasks([far, old, close], TODAY, NOW, 'normal').map((s) => s.task.id)).toEqual([
      'close',
      'old',
    ]);
  });

  test('order: nearest deadline, then more postpones, then older', () => {
    const a = task({ id: 'a', plannedOn: '2026-11-01' });
    const b = task({ id: 'b', plannedOn: '2026-12-01', postponedCount: 4 });
    const c = task({ id: 'c', plannedOn: '2026-11-20' });
    expect(staleTasks([a, c, b], TODAY, NOW, 'normal').map((s) => s.task.id)).toEqual([
      'b',
      'a',
      'c',
    ]);
  });

  test('only open, undeleted, one-off tasks with a day up to today', () => {
    const old = { plannedOn: '2026-11-01' };
    const tasks = [
      task({ ...old, id: 'occ', templateId: 'tpl' }),
      task({ ...old, id: 'tpl', recurrence: { freq: 'daily' } }),
      task({ ...old, id: 'done', status: 'done' }),
      task({ ...old, id: 'gone', deletedAt: '2026-12-09T10:00:00Z' }),
      task({ ...old, id: 'undated', date: null, plannedOn: null }),
      task({ ...old, id: 'future', date: '2026-12-11' }),
      task({ ...old, id: 'past', date: '2026-12-02' }),
    ];
    expect(staleTasks(tasks, TODAY, NOW, 'normal').map((s) => s.task.id)).toEqual(['past']);
  });

  test('« Douce » stays at level 1', () => {
    const t = task({ plannedOn: '2026-11-20' });
    expect(staleTasks([t], TODAY, NOW, 'gentle')[0]).toMatchObject({ days: 20, level: 1 });
  });
});

describe('sleepyTask', () => {
  test('the oldest task with no day, created two weeks ago or more', () => {
    const undated = { date: null, plannedOn: null };
    const tasks = [
      task({ ...undated, id: 'young', createdAt: '2026-11-27T09:00:00Z' }),
      task({ ...undated, id: 'old', createdAt: '2026-11-20T09:00:00Z' }),
      task({ ...undated, id: 'older', createdAt: '2026-11-10T09:00:00Z' }),
      task({ ...undated, id: 'tpl', createdAt: '2026-10-01T09:00:00Z', recurrence: {} }),
    ];
    expect(sleepyTask(tasks, TODAY, TZ)).toMatchObject({ task: { id: 'older' }, days: 30 });
    expect(sleepyTask(tasks.slice(0, 1), TODAY, TZ)).toBeNull();
  });
});

describe('missedHabits', () => {
  test('two planned days missed in a row is level 1, four is level 2', () => {
    expect(missedHabits([habit()], [], [], TODAY, TZ, 'normal')).toEqual([
      expect.objectContaining({ id: 'h1', kind: 'habit', missed: 15, level: 2 }),
    ]);
    const logs = [log('h1', '2026-12-07')];
    expect(missedHabits([habit()], [], logs, TODAY, TZ, 'normal')).toEqual([
      expect.objectContaining({ missed: 2, level: 1 }),
    ]);
    expect(missedHabits([habit()], [], [log('h1', '2026-12-08')], TODAY, TZ, 'normal')).toEqual([]);
    expect(missedHabits([habit()], [], [log('h1', '2026-12-05')], TODAY, TZ, 'normal')).toEqual([
      expect.objectContaining({ missed: 4, level: 2 }),
    ]);
  });

  test('days it is not planned are skipped', () => {
    const monThu = habit({ days: [1, 4] });
    const logs = [log('h1', '2026-11-30')]; // Mon 30 Nov done; Thu 3 and Mon 7 missed
    expect(missedHabits([monThu], [], logs, TODAY, TZ, 'normal')).toEqual([
      expect.objectContaining({ missed: 2 }),
    ]);
  });

  test('never when not planned today, done today, or just created', () => {
    const monThu = habit({ days: [1, 4] });
    expect(missedHabits([monThu], [], [], '2026-12-09', TZ, 'normal')).toEqual([]);
    const fresh = habit({ createdAt: '2026-12-09T08:00:00Z' });
    expect(missedHabits([fresh], [], [], TODAY, TZ, 'normal')).toEqual([]);
    expect(missedHabits([habit()], [], [log('h1', TODAY)], TODAY, TZ, 'normal')).toEqual([]);
  });

  test('a routine missed as a whole speaks for its habits, and comes first', () => {
    const routine: NRoutine = {
      id: 'r1',
      name: 'Routine du matin',
      reminderTime: '07:30',
      deletedAt: null,
    };
    const habits = [
      habit({ id: 'a', routineId: 'r1' }),
      habit({ id: 'b', routineId: 'r1' }),
      habit({ id: 'solo', name: 'Sport' }),
    ];
    const logs = ['a', 'b'].map((id) => log(id, '2026-12-07')).concat(log('solo', '2026-12-01'));
    expect(missedHabits(habits, [routine], logs, TODAY, TZ, 'normal')).toEqual([
      expect.objectContaining({ id: 'r1', kind: 'routine', name: 'Routine du matin', missed: 2 }),
      expect.objectContaining({ id: 'solo', kind: 'habit', missed: 8 }),
    ]);
  });
});

test('coachCap: one, two or three a day', () => {
  expect([coachCap('gentle'), coachCap('normal'), coachCap('kick')]).toEqual([1, 2, 3]);
});

test('the server and the app rows fit these rules', () => {
  // A compile-time check: tsc fails if a field the rules read is missing or of another type.
  type Fits<A, B> = A extends B ? true : false;
  const fits: [
    Fits<import('./reminders.ts').RTask, NTask>,
    Fits<import('./reminders.ts').RHabit, NHabit>,
    Fits<import('./reminders.ts').RRoutine, NRoutine>,
    Fits<import('../../../src/data/types').Task, NTask>,
    Fits<import('../../../src/data/types').Habit, NHabit>,
    Fits<import('../../../src/data/types').Routine, NRoutine>,
    Fits<import('../../../src/data/types').HabitLog, NLog>,
  ] = [true, true, true, true, true, true, true];
  expect(fits.every(Boolean)).toBe(true);
});
