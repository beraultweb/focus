import { CATALOG, coachOfMoment, coachText } from './coach.ts';
import { plannedReminders, type CoachSituation } from './reminders.ts';
import { DEFAULT_SETTINGS } from './settings.ts';
import { zonedInstant } from './time.ts';

const D = '2026-12-07';
const at = (hhmm: string) => zonedInstant(D, hhmm, 'Europe/Paris');
const DEADLINE_SITUATIONS: CoachSituation[] = [
  'step1',
  'step2',
  'step2b',
  'step3',
  'lastCall',
  'step4',
  'after',
  'later',
  'eve',
  'prep',
  'prepLast',
  'momentDeadline',
];

test('every situation has at least three variants and no "tu dois"', () => {
  for (const [situation, variants] of Object.entries(CATALOG)) {
    expect(variants.length, situation).toBeGreaterThanOrEqual(3);
    for (const v of variants) {
      expect(v.toLowerCase()).not.toContain('tu dois');
      if (!DEADLINE_SITUATIONS.includes(situation as CoachSituation)) {
        expect(v, situation).not.toContain('{deadline}');
      }
    }
  }
});

test('two steps in a row never get the same text', () => {
  for (const situation of Object.keys(CATALOG) as CoachSituation[]) {
    for (let nth = 0; nth < 5; nth++) {
      const a = coachText(situation, 'task-1:2026-12-07', nth, { deadline: 'avant 18 h' });
      const b = coachText(situation, 'task-1:2026-12-07', nth + 1, { deadline: 'avant 18 h' });
      expect(a).not.toBe(b);
    }
  }
});

test('the same seed gives the same text', () => {
  expect(coachText('after', 'x:2026-12-07', 2)).toBe(coachText('after', 'x:2026-12-07', 2));
});

test('deadline placeholders are filled and the sentence starts with a capital', () => {
  for (let nth = 0; nth < 3; nth++) {
    const text = coachText('eve', 'y', nth, { deadline: 'demain avant 14 h' });
    expect(text).not.toContain('{');
    expect(text[0]).toBe(text[0].toUpperCase());
  }
  const reminders = plannedReminders(D, {
    settings: DEFAULT_SETTINGS,
    tasks: [
      {
        id: 't1',
        title: 'Dossier',
        date: D,
        time: null,
        deadlineAt: at('18:00').toISOString(),
        needsPrep: false,
        isPriority: true,
        status: 'open',
        recurrence: null,
        templateId: null,
        createdAt: '2026-12-01T09:00:00Z',
        deletedAt: null,
      },
    ],
    habits: [],
    routines: [],
    logs: [],
  });
  for (const r of reminders) {
    expect(r.body).toBe(coachText(r.situation, `t1:${D}`, r.nth, { deadline: r.deadline ?? '' }));
    expect(r.body).not.toContain('{');
  }
});

describe('the message of the moment', () => {
  const s = DEFAULT_SETTINGS;
  const prio = (p: Partial<{ title: string; deadlineAt: string | null; done: boolean }> = {}) => ({
    title: 'Dossier',
    deadlineAt: null,
    done: false,
    ...p,
  });
  const streaky = { name: 'Lire', streak: 4, done: false };

  test('a deadline less than 3 hours away comes first', () => {
    const m = coachOfMoment(at('16:00'), s, {
      priorities: [prio({ deadlineAt: at('18:00').toISOString() })],
      habits: [streaky],
    });
    expect(m).toMatchObject({ situation: 'momentDeadline', tone: 'insist' });
    expect(m!.text).toContain('Dossier');
  });

  test('then a priority still open in the afternoon', () => {
    const m = coachOfMoment(at('14:00'), s, { priorities: [prio()], habits: [streaky] });
    expect(m).toMatchObject({ situation: 'momentPriorityLate', tone: 'insist' });
  });

  test('then a streak in danger at the end of the afternoon', () => {
    const m = coachOfMoment(at('18:00'), s, {
      priorities: [prio({ done: true })],
      habits: [streaky, { name: 'Courir', streak: 2, done: false }],
    });
    expect(m).toMatchObject({ situation: 'momentStreak', tone: 'insist' });
    expect(m!.text).toContain('Lire');
    expect(
      coachOfMoment(at('16:00'), s, { priorities: [prio({ done: true })], habits: [streaky] })
        ?.situation,
    ).toBe('momentBravo');
  });

  test('then the morning with priorities to do', () => {
    const m = coachOfMoment(at('09:00'), s, { priorities: [prio()], habits: [] });
    expect(m).toMatchObject({ situation: 'momentMorning', tone: 'calm' });
  });

  test('then every priority done', () => {
    const m = coachOfMoment(at('19:00'), s, {
      priorities: [prio({ done: true }), prio({ done: true })],
      habits: [{ name: 'Lire', streak: 4, done: true }],
    });
    expect(m).toMatchObject({ situation: 'momentBravo', tone: 'calm' });
  });

  test('otherwise nothing', () => {
    expect(coachOfMoment(at('19:00'), s, { priorities: [], habits: [] })).toBeNull();
  });
});
