import { occurrenceId } from './recurrence.ts';
import {
  dueReminders,
  nextReminder,
  plannedReminders,
  reviewReminder,
  type RHabit,
  type RLog,
  type RRoutine,
  type RTask,
  type Reminder,
  type ReminderData,
} from './reminders.ts';
import { DEFAULT_SETTINGS, type ReminderSettings } from './settings.ts';
import { addDays, zonedInstant, zonedTime } from './time.ts';

const TZ = 'Europe/Paris';
const D = '2026-12-07'; // a Monday, winter time (UTC+1)
const at = (date: string, hhmm: string, tz = TZ) => zonedInstant(date, hhmm, tz);
const iso = (date: string, hhmm: string) => at(date, hhmm).toISOString();

function task(p: Partial<RTask> = {}): RTask {
  return {
    id: 't1',
    title: 'Dossier',
    date: D,
    time: null,
    deadlineAt: null,
    needsPrep: false,
    isPriority: false,
    status: 'open',
    recurrence: null,
    templateId: null,
    createdAt: '2026-12-01T09:00:00Z',
    deletedAt: null,
    ...p,
  };
}

function habit(p: Partial<RHabit> = {}): RHabit {
  return {
    id: 'h1',
    name: 'Lire',
    days: [],
    reminderTime: '07:45',
    routineId: null,
    archived: false,
    deletedAt: null,
    ...p,
  };
}

function data(
  tasks: RTask[],
  extra: Partial<ReminderData> & { s?: Partial<ReminderSettings> } = {},
): ReminderData {
  const { s, ...rest } = extra;
  return {
    settings: { ...DEFAULT_SETTINGS, ...s },
    tasks,
    habits: [],
    routines: [],
    logs: [],
    ...rest,
  };
}

const times = (rs: Reminder[], tz = TZ) => rs.map((r) => zonedTime(r.at, tz));
const steps = (rs: Reminder[]) => rs.map((r) => r.step);

describe('tasks with a deadline today', () => {
  const due18 = task({ isPriority: true, deadlineAt: iso(D, '18:00') });

  test('a priority with a deadline at 18 h is reminded at 8 h, 13 h 30, 17 h, 18 h and 20 h', () => {
    const normal = plannedReminders(D, data([due18]));
    expect(times(normal)).toEqual(['08:00', '13:30', '17:00', '18:00', '20:00']);
    expect(steps(normal)).toEqual(['s1', 's2', 's3', 's4', 'a1']);
    expect(normal.map((r) => r.situation)).toEqual(['step1', 'step2', 'step3', 'step4', 'after']);
    expect(normal[0].key).toBe(`task:t1:${D}:s1`);
    expect(normal[0].deadline).toBe('avant 18 h');
    expect(normal.map((r) => r.nth)).toEqual([0, 1, 2, 3, 4]);

    const kick = plannedReminders(D, data([due18], { s: { insistence: 'kick' } }));
    expect(times(kick)).toEqual(['08:00', '13:30', '16:00', '17:00', '18:00', '20:00']);

    const gentle = plannedReminders(D, data([due18], { s: { insistence: 'gentle' } }));
    expect(times(gentle)).toEqual(['08:00', '18:00']);
  });

  test('an early deadline drops the steps that would come before earlier ones', () => {
    const rs = plannedReminders(D, data([task({ deadlineAt: iso(D, '09:00') })]));
    expect(steps(rs).slice(0, 2)).toEqual(['s1', 's4']);
    expect(times(rs).slice(0, 2)).toEqual(['08:00', '09:00']);
  });

  test('a deadline before the morning keeps the reminders before it', () => {
    const rs = plannedReminders(
      D,
      data([task({ deadlineAt: iso(D, '08:00') })], { s: { quietEnd: '05:00' } }),
    );
    expect(steps(rs).slice(0, 3)).toEqual(['s2', 's3', 's4']);
    expect(times(rs).slice(0, 3)).toEqual(['05:00', '07:00', '08:00']);
  });
});

describe('priorities and later deadlines', () => {
  test('a priority without a deadline is reminded at 8 h, 13 h 30 and 17 h 30', () => {
    const p = task({ isPriority: true });
    const rs = plannedReminders(D, data([p]));
    expect(times(rs)).toEqual(['08:00', '13:30', '17:30']);
    expect(rs.map((r) => r.situation)).toEqual(['priority1', 'priority2', 'priority3']);
    const gentle = plannedReminders(D, data([p], { s: { insistence: 'gentle' } }));
    expect(times(gentle)).toEqual(['08:00', '17:30']);
  });

  test('a priority planned today with a deadline in three days gets the priority series', () => {
    const p = task({ isPriority: true, deadlineAt: iso(addDays(D, 3), '14:00') });
    expect(times(plannedReminders(D, data([p])))).toEqual(['08:00', '13:30', '17:30']);
  });

  test('a task due in three days is reminded each planned morning only', () => {
    const t = task({ deadlineAt: iso(addDays(D, 3), '14:00') });
    const rs = plannedReminders(D, data([t]));
    expect(steps(rs)).toEqual(['m']);
    expect(times(rs)).toEqual(['08:00']);
    expect(rs[0].situation).toBe('later');
    expect(rs[0].deadline).toBe('jeudi avant 14 h');
    expect(plannedReminders(addDays(D, 1), data([t]))).toEqual([]);
  });

  test('the day before a deadline brings one reminder at 17 h 30', () => {
    const t = task({ date: addDays(D, 1), deadlineAt: iso(addDays(D, 1), '14:00') });
    const rs = plannedReminders(D, data([t]));
    expect(steps(rs)).toEqual(['eve']);
    expect(times(rs)).toEqual(['17:30']);
    expect(rs[0].situation).toBe('eve');
    expect(rs[0].deadline).toBe('demain avant 14 h');
  });

  test('a task to prepare the day before is reminded towards 18 h the day before and keeps its steps on the day', () => {
    const t = task({
      date: addDays(D, 1),
      needsPrep: true,
      deadlineAt: iso(addDays(D, 1), '14:00'),
    });
    const before = plannedReminders(D, data([t]));
    expect(steps(before)).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(times(before)).toEqual(['08:00', '13:30', '17:00', '18:00']);
    expect(before.map((r) => r.situation)).toEqual(['prep', 'prep', 'prep', 'prepLast']);
    const day = plannedReminders(addDays(D, 1), data([t]));
    expect(times(day).slice(0, 4)).toEqual(['08:00', '11:00', '13:00', '14:00']);
  });

  test('a deadline passed yesterday counts as no deadline once the task is replanned', () => {
    const old = iso(addDays(D, -1), '14:00');
    const prio = task({ id: 'p', isPriority: true, deadlineAt: old });
    const timed = task({ id: 't', time: '10:00', deadlineAt: old });
    const rs = plannedReminders(D, data([prio, timed]));
    expect(rs.filter((r) => r.targetId === 'p').map((r) => r.step)).toEqual(['s1', 's2', 's3']);
    expect(rs.filter((r) => r.targetId === 't').map((r) => r.step)).toEqual(['t']);
  });
});

describe('plain tasks, recurring tasks, habits and routines', () => {
  test('a plain task with a time gets one reminder at that time', () => {
    const rs = plannedReminders(D, data([task({ time: '10:00' }), task({ id: 'no-time' })]));
    expect(rs).toHaveLength(1);
    expect(times(rs)).toEqual(['10:00']);
    expect(rs[0]).toMatchObject({ step: 't', situation: 'simple', kind: 'task', title: 'Dossier' });
  });

  test('a done, dropped or deleted task gets nothing', () => {
    const base = { isPriority: true, deadlineAt: iso(D, '18:00') };
    const rs = plannedReminders(
      D,
      data([
        task({ ...base, id: 'a', status: 'done' }),
        task({ ...base, id: 'b', status: 'dropped' }),
        task({ ...base, id: 'c', deletedAt: '2026-12-07T09:00:00Z' }),
      ]),
    );
    expect(rs).toEqual([]);
  });

  const template = task({
    id: 'tpl',
    title: 'Sport',
    date: null,
    time: '19:00',
    recurrence: { freq: 'daily' },
  });

  test("today's occurrence of a recurring task is reminded even if the app never created it", () => {
    const rs = plannedReminders(D, data([template]));
    expect(rs).toHaveLength(1);
    expect(rs[0]).toMatchObject({
      targetId: occurrenceId('tpl', D),
      step: 't',
      title: 'Sport',
    });
    expect(times(rs)).toEqual(['19:00']);
  });

  test("a done or deleted occurrence stops the template's reminder", () => {
    const occ = (p: Partial<RTask>) =>
      task({
        ...template,
        id: occurrenceId('tpl', D),
        date: D,
        recurrence: null,
        templateId: 'tpl',
        ...p,
      });
    expect(plannedReminders(D, data([template, occ({ status: 'done' })]))).toEqual([]);
    expect(
      plannedReminders(D, data([template, occ({ deletedAt: '2026-12-07T06:00:00Z' })])),
    ).toEqual([]);
    expect(times(plannedReminders(D, data([template, occ({ time: '20:00' })])))).toEqual(['20:00']);
  });

  test('a habit not yet checked is reminded at its time, not on unscheduled days', () => {
    const weekdays = habit({ days: [1, 2, 3, 4, 5] });
    const rs = plannedReminders(D, data([], { habits: [weekdays] }));
    expect(rs).toHaveLength(1);
    expect(rs[0]).toMatchObject({ kind: 'habit', step: 'h', situation: 'habit', title: 'Lire' });
    expect(times(rs)).toEqual(['07:45']);

    const done: RLog = { habitId: 'h1', date: D, deletedAt: null };
    expect(plannedReminders(D, data([], { habits: [weekdays], logs: [done] }))).toEqual([]);
    const unchecked: RLog = { ...done, deletedAt: '2026-12-07T07:00:00Z' };
    expect(plannedReminders(D, data([], { habits: [weekdays], logs: [unchecked] }))).toHaveLength(
      1,
    );
    expect(plannedReminders(addDays(D, 5), data([], { habits: [weekdays] }))).toEqual([]);
    expect(plannedReminders(D, data([], { habits: [habit({ archived: true })] }))).toEqual([]);
  });

  test('a routine is reminded while one of its habits is not done, without duplicate habit reminders', () => {
    const routine: RRoutine = { id: 'r1', name: 'Matin', reminderTime: '07:45', deletedAt: null };
    const habits = [
      habit({ id: 'h1', routineId: 'r1', reminderTime: '07:45' }),
      habit({ id: 'h2', routineId: 'r1', reminderTime: null }),
      habit({ id: 'h3', routineId: 'r1', reminderTime: '12:00' }),
    ];
    const rs = plannedReminders(D, data([], { habits, routines: [routine] }));
    expect(rs.map((r) => `${r.kind}:${r.targetId}`)).toEqual(['routine:r1', 'habit:h3']);
    expect(rs[0]).toMatchObject({ step: 'r', situation: 'routine', title: 'Matin' });

    const logs: RLog[] = ['h1', 'h2', 'h3'].map((habitId) => ({
      habitId,
      date: D,
      deletedAt: null,
    }));
    expect(plannedReminders(D, data([], { habits, routines: [routine], logs }))).toEqual([]);
  });
});

describe('due reminders and edge cases', () => {
  const due18 = task({ isPriority: true, deadlineAt: iso(D, '18:00') });

  test('due reminders are those less than 10 minutes late and not yet sent', () => {
    const d = data([due18]);
    expect(steps(dueReminders(at(D, '13:39'), d, new Set()))).toEqual(['s2']);
    expect(dueReminders(at(D, '13:29'), d, new Set())).toEqual([]);
    expect(dueReminders(at(D, '13:41'), d, new Set())).toEqual([]);
    expect(dueReminders(at(D, '13:35'), d, new Set([`task:t1:${D}:s2`]))).toEqual([]);
  });

  test('a reminder just before midnight is still due just after', () => {
    const late = task({ time: '23:55' });
    const d = data([late], { s: { quietStart: '23:59', quietEnd: '06:00' } });
    expect(steps(dueReminders(at(addDays(D, 1), '00:02'), d, new Set()))).toEqual(['t']);
  });

  test("reminders follow the settings timezone, not the machine's", () => {
    const ny = 'America/New_York';
    const rs = plannedReminders(D, data([task({ isPriority: true })], { s: { timezone: ny } }));
    expect(rs[0].at.toISOString()).toBe('2026-12-07T13:00:00.000Z');
    expect(times(rs, ny)).toEqual(['08:00', '13:30', '17:30']);
  });

  test('steps use local time on the daylight-saving day', () => {
    const day = '2027-03-28';
    const t = task({ date: day, isPriority: true, deadlineAt: at(day, '14:00').toISOString() });
    const rs = plannedReminders(day, data([t]));
    expect(times(rs)).toEqual(['08:00', '11:00', '13:00', '14:00', '16:00', '18:00', '20:00']);
    expect(rs[1].at.toISOString()).toBe('2027-03-28T09:00:00.000Z');
  });

  test('quiet hours that cross midnight drop the reminder', () => {
    const p = task({ isPriority: true });
    expect(times(plannedReminders(D, data([p], { s: { morningTime: '07:00' } })))).toEqual([
      '13:30',
      '17:30',
    ]);
    const night = { quietStart: '01:00', quietEnd: '06:00' };
    expect(times(plannedReminders(D, data([task({ time: '23:00' })], { s: night })))).toEqual([
      '23:00',
    ]);
    expect(plannedReminders(D, data([task({ time: '23:00' })]))).toEqual([]);
  });

  test("nextReminder gives the next step of a task, tomorrow when today's are over", () => {
    expect(nextReminder('t1', at(D, '14:00'), data([due18]))?.at).toEqual(at(D, '17:00'));
    const tomorrow = task({ isPriority: true, date: addDays(D, 1) });
    expect(nextReminder('t1', at(D, '20:00'), data([tomorrow]))?.at).toEqual(
      at(addDays(D, 1), '08:00'),
    );
    expect(nextReminder('t1', at(D, '20:00'), data([task()]))).toBeNull();
  });
});

test('an evening deadline gets a last call before the quiet hours', () => {
  const steps = (hhmm: string) =>
    plannedReminders(D, data([task({ deadlineAt: iso(D, hhmm) })])).map((r) => [
      r.step,
      zonedTime(r.at, TZ),
      r.situation,
    ]);
  expect(steps('23:30')).toEqual([
    ['s1', '08:00', 'step1'],
    ['s2', '13:30', 'step2'],
    ['sq', '21:45', 'lastCall'],
  ]);
  expect(steps('22:00').map(([step]) => step)).toEqual(['s1', 's2', 's3', 'sq']);
  // Before the quiet hours, nothing changes.
  expect(steps('20:00').map(([step]) => step)).toEqual(['s1', 's2', 's3', 's4']);
});

describe('the evening review', () => {
  const review = (rs: Reminder[]) => rs.filter((r) => r.kind === 'review');

  test('the evening review is planned at the review time', () => {
    const r = reviewReminder(D, data([]));
    expect(r).toMatchObject({
      kind: 'review',
      targetId: '',
      step: 'evening',
      key: `review::${D}:evening`,
      title: 'Bilan du soir',
      situation: 'reviewEvening',
    });
    expect(r!.at.toISOString()).toBe('2026-12-07T20:00:00.000Z');
    expect(plannedReminders(D, data([])).some((x) => x.kind === 'review')).toBe(false);
  });

  test('no evening review once the day is validated', () => {
    expect(reviewReminder(D, data([], { reviewed: [D] }))).toBeNull();
    expect(review(dueReminders(at(D, '21:03'), data([], { reviewed: [D] }), new Set()))).toEqual(
      [],
    );
  });

  test('no evening review in quiet hours', () => {
    expect(reviewReminder(D, data([], { s: { reviewTime: '22:30' } }))).toBeNull();
  });

  test('the review reminder is due once', () => {
    const now = at(D, '21:03');
    expect(review(dueReminders(now, data([]), new Set()))).toHaveLength(1);
    expect(review(dueReminders(now, data([]), new Set([`review::${D}:evening`])))).toEqual([]);
  });
});
