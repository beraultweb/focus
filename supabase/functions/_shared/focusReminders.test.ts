import { CATALOG } from './coach.ts';
import type { FocusSessionCore } from './focus.ts';
import { dueFocusReminders } from './focusReminders.ts';

const at = (hhmm: string, ss = 0) => new Date(`2026-12-07T${hhmm}:${String(ss).padStart(2, '0')}Z`);

function session(over: Partial<FocusSessionCore> = {}): FocusSessionCore {
  return {
    id: 'f1',
    taskIds: ['t1'],
    plannedMin: 25,
    breakMin: 5,
    startedAt: at('10:00').toISOString(),
    endsAt: at('10:25').toISOString(),
    pausedAt: null,
    focusS: 0,
    status: 'running',
    outcomeNote: null,
    deletedAt: null,
    ...over,
  };
}
const focus = (over: Partial<FocusSessionCore> = {}) => ({
  session: session(over),
  taskTitle: 'Dossier',
});

test('the end of focus is sent once', () => {
  expect(dueFocusReminders(at('10:24'), focus(), new Set())).toEqual([]);
  const [r] = dueFocusReminders(at('10:25', 30), focus(), new Set());
  expect(r).toMatchObject({
    kind: 'focus',
    targetId: 'f1',
    step: 'end',
    title: 'Focus',
    situation: 'focusEnd',
    key: `focus:f1:end:${at('10:25').toISOString()}`,
  });
  expect(CATALOG.focusEnd).toContain(r.body);
  expect(dueFocusReminders(at('10:26'), focus(), new Set([r.key]))).toEqual([]);
});

test("an expired pause sends « c'est reparti » and moves the end by 5 minutes", () => {
  const paused = focus({ status: 'paused', pausedAt: at('10:10').toISOString() });
  expect(dueFocusReminders(at('10:14'), paused, new Set())).toEqual([]);
  const [resume] = dueFocusReminders(at('10:15', 10), paused, new Set());
  expect(resume).toMatchObject({ step: 'resume', situation: 'focusResume', at: at('10:15') });
  expect(resume.body).toContain('Dossier');
  expect(dueFocusReminders(at('10:26'), paused, new Set())).toEqual([]);
  expect(dueFocusReminders(at('10:30', 5), paused, new Set())[0]).toMatchObject({
    step: 'end',
    at: at('10:30'),
  });
});

test('the end of the break is sent', () => {
  const [r] = dueFocusReminders(
    at('10:30', 20),
    focus({ status: 'done', focusS: 1500 }),
    new Set(),
  );
  expect(r).toMatchObject({ step: 'breakEnd', situation: 'focusBreakEnd', at: at('10:30') });
  // Still sent when the outcome was not answered yet.
  expect(dueFocusReminders(at('10:30', 20), focus(), new Set()).map((r) => r.step)).toContain(
    'breakEnd',
  );
});

test('a break of 0 minutes sends no break notification', () => {
  const steps = dueFocusReminders(at('10:25', 5), focus({ breakMin: 0 }), new Set()).map(
    (r) => r.step,
  );
  expect(steps).toEqual(['end']);
});

test('a stopped session sends nothing', () => {
  for (const t of [at('10:25', 5), at('10:30', 5)]) {
    expect(dueFocusReminders(t, focus({ status: 'stopped' }), new Set())).toEqual([]);
    expect(
      dueFocusReminders(t, focus({ deletedAt: at('10:01').toISOString() }), new Set()),
    ).toEqual([]);
  }
  expect(dueFocusReminders(at('10:25', 5), null, new Set())).toEqual([]);
});

test('focus notifications ignore quiet hours', () => {
  // 23:00 in Paris, inside the default quiet hours.
  const late = focus({
    startedAt: '2026-12-07T21:35:00Z',
    endsAt: '2026-12-07T22:00:00Z',
  });
  expect(dueFocusReminders(new Date('2026-12-07T22:00:30Z'), late, new Set())).toHaveLength(1);
});

test('a late cron run within 10 minutes still sends, later does not', () => {
  expect(dueFocusReminders(at('10:34', 59), focus({ breakMin: 0 }), new Set())).toHaveLength(1);
  expect(dueFocusReminders(at('10:35'), focus({ breakMin: 0 }), new Set())).toHaveLength(0);
});

test('the end of a session with no break asks what was done, without « pause »', () => {
  const [r] = dueFocusReminders(at('10:25', 30), focus({ breakMin: 0 }), new Set());
  expect(r.situation).toBe('focusEndNoBreak');
  expect(r.body.toLowerCase()).not.toContain('pause');
  expect(r.body).toMatch(/accompli|fait|fini/);
  const [withBreak] = dueFocusReminders(at('10:25', 30), focus(), new Set());
  expect(withBreak.body).toMatch(/accompli|fait|fini/);
});

test('the resume after a pause names the task and the minutes left', () => {
  const paused = focus({ status: 'paused', pausedAt: at('10:13').toISOString() });
  const [resume] = dueFocusReminders(at('10:18', 10), paused, new Set());
  expect(resume.body).toContain('Dossier');
  expect(resume.body).toContain('12 min');
  const noTask = { ...paused, taskTitle: null };
  const [plain] = dueFocusReminders(at('10:18', 10), noTask, new Set());
  expect(plain.body).toContain('12 min');
  expect(plain.body).not.toMatch(/ {2}|: ,/);
});
