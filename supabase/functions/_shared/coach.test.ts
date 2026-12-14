import {
  CATALOG,
  coachOfMoment,
  coachText,
  focusCoach,
  nowSuggestion,
  reviewCoach,
} from './coach.ts';
import { focusState, type FocusSessionCore } from './focus.ts';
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
      expect(v, situation).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  }
});

test('every focus situation has its words', () => {
  for (const situation of [
    'focusStart',
    'focusHalf',
    'focusLast',
    'focusPaused',
    'focusBreak',
    'focusEnd',
    'focusResume',
    'focusBreakEnd',
    'focusOutcome',
  ] as CoachSituation[]) {
    expect(CATALOG[situation]?.length, situation).toBeGreaterThanOrEqual(3);
  }
});

test('every review situation has its words', () => {
  for (const situation of [
    'reviewHigh',
    'reviewMid',
    'reviewLow',
    'reviewEmpty',
    'reviewPlanned',
    'reviewEvening',
  ] as CoachSituation[]) {
    expect(CATALOG[situation]?.length, situation).toBeGreaterThanOrEqual(3);
  }
  expect(CATALOG.reviewHigh).toContain(reviewCoach(85, 'd'));
  expect(CATALOG.reviewHigh).toContain(reviewCoach(80, 'd'));
  expect(CATALOG.reviewLow).toContain(reviewCoach(39, 'd'));
  expect(CATALOG.reviewMid).toContain(reviewCoach(60, 'd'));
  expect(CATALOG.reviewMid).toContain(reviewCoach(40, 'd'));
  expect(CATALOG.reviewEmpty).toContain(reviewCoach(null, 'd'));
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
        estimateMin: null,
        deadlineAt: at('18:00').toISOString(),
        needsPrep: false,
        isPriority: true,
        status: 'open',
        recurrence: null,
        templateId: null,
        plannedOn: null,
        postponedCount: 0,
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

describe('the focus coach', () => {
  const t = (hhmm: string) => new Date(`2026-12-07T${hhmm}:00Z`);
  const session = (over: Partial<FocusSessionCore> = {}): FocusSessionCore => ({
    id: 'f1',
    taskIds: ['t1'],
    plannedMin: 25,
    breakMin: 5,
    startedAt: t('10:00').toISOString(),
    endsAt: t('10:25').toISOString(),
    pausedAt: null,
    focusS: 0,
    status: 'running',
    outcomeNote: null,
    deletedAt: null,
    ...over,
  });
  const say = (s: FocusSessionCore, now: Date) => focusCoach(focusState(s, now), s, now);

  test('the focus coach follows the session', () => {
    const s = session();
    expect(CATALOG.focusStart).toContain(say(s, t('10:02')));
    expect(CATALOG.focusHalf).toContain(say(s, t('10:13')));
    expect(CATALOG.focusLast).toContain(say(s, t('10:21')));
    expect(CATALOG.focusBreak).toContain(say(s, t('10:27')));
    expect(CATALOG.focusOutcome).toContain(say(s, t('10:31')));
    const paused = session({ status: 'paused', pausedAt: t('10:05').toISOString() });
    expect(CATALOG.focusPaused).toContain(say(paused, t('10:06')));
  });

  test('a phase keeps the same words for the whole phase', () => {
    const s = session();
    expect(say(s, t('10:01'))).toBe(say(s, t('10:09')));
  });
});

test('the project words use only their own placeholders, all filled', () => {
  const own: Partial<Record<CoachSituation, string[]>> = {
    projectIdle: ['{title}'],
    projectTarget: ['{title}', '{left}', '{days}'],
  };
  for (const [situation, allowed] of Object.entries(own)) {
    const variants = CATALOG[situation as CoachSituation];
    expect(variants?.length, situation).toBeGreaterThanOrEqual(3);
    for (const v of variants) {
      for (const p of v.match(/\{\w+\}/g) ?? []) expect(allowed, v).toContain(p);
      for (const p of allowed) expect(v, situation).toContain(p);
    }
  }
  for (let nth = 0; nth < 3; nth++) {
    const text = coachText('projectTarget', 'p', nth, {
      title: 'Agence IA',
      left: '3 tâches',
      days: '12 jours',
    });
    expect(text).not.toContain('{');
  }
  expect(CATALOG.projectIdle[0]).toBe(
    '{title} : rien de prévu cette semaine. Tu mets une tâche demain ?',
  );
});

test('the first words of a block say which block starts and ask about the one before', () => {
  expect(CATALOG.blockNext[0]).toBe("C'est l'heure de {title}. Et {prev}, c'est fini ?");
  expect(CATALOG.blockEnd[0]).toBe("{title} devait finir à {end}. C'est fait ?");
});

describe('the cash tone', () => {
  const NEW: Record<string, string[]> = {
    stale1: ['title', 'days'],
    stale2: ['title', 'days'],
    pushed: ['title', 'days'],
    sleepy: ['title', 'days'],
    missed1: ['title', 'days'],
    missed2: ['title', 'days'],
    noPriority: [],
    nothingDone: [],
    comeback: [],
    milestone: ['title', 'days'],
    suggest: ['title', 'dur', 'free', 'until'],
  };

  test('every situation has at least three ways to say it', () => {
    for (const s of Object.keys(NEW)) expect(CATALOG).toHaveProperty(s);
    for (const [s, variants] of Object.entries(CATALOG))
      expect(variants.length, s).toBeGreaterThanOrEqual(3);
  });

  test('blunt, never rude: no swear word, no emoji', () => {
    const rude = /\b(putain|merde|cons?|connard|cul|chier|bordel|fout\w*|salaud)\b/i;
    for (const [s, variants] of Object.entries(CATALOG))
      for (const v of variants) {
        expect(v, s).not.toMatch(rude);
        expect(v, s).not.toMatch(/\p{Extended_Pictographic}/u);
      }
  });

  test('the new situations only use their own placeholders', () => {
    for (const [s, allowed] of Object.entries(NEW))
      for (const v of CATALOG[s as CoachSituation]) {
        const used = [...v.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
        for (const p of used) expect(allowed, `${s}: ${v}`).toContain(p);
        if (/^(stale|missed)/.test(s))
          expect(used, v).toEqual(expect.arrayContaining(['title', 'days']));
      }
  });

  test('the words Evan chose', () => {
    expect(CATALOG.stale1[0]).toBe(
      '{days} que « {title} » traîne. Arrête de tourner autour : tu la fais maintenant.',
    );
    expect(CATALOG.missed1[0]).toBe(
      "« {title} » ratée {days} de suite. Tu lâches déjà ? Reprends aujourd'hui.",
    );
    expect(CATALOG.momentBravo[0]).toBe('Toutes tes priorités sont faites. Là, tu assures.');
  });

  test('the « Maintenant » line fills its four blanks', () => {
    const text = coachText('suggest', 'x', 0, {
      title: 'Banque',
      dur: '15 min',
      free: '40 min',
      until: '14 h',
    });
    expect(text).toMatch(/^Maintenant : Banque \(15 min\)/);
    expect(text).toContain('40 min');
    expect(text).toContain('14 h');
  });
});

describe('the new moments, in their order', () => {
  const s = DEFAULT_SETTINGS; // morning 08:00, afternoon 13:30, late afternoon 17:30
  const MON = (hhmm: string) => zonedInstant('2026-12-14', hhmm, 'Europe/Paris');
  const TUE = (hhmm: string) => zonedInstant('2026-12-15', hhmm, 'Europe/Paris');
  const open = { title: 'Dossier', deadlineAt: null, done: false };
  const stale = { id: 't9', title: 'Rapport', days: 9, level: 1 as const };
  const missed = {
    id: 'h1',
    kind: 'habit' as const,
    name: 'Lire',
    missed: 2,
    level: 1 as const,
    reminderTime: null,
    everyDay: true,
  };
  const sleepy = { id: 't5', title: 'Ranger la cave', days: 21 };
  const sit = (now: Date, input: Parameters<typeof coachOfMoment>[2]) =>
    coachOfMoment(now, s, input)?.situation;

  test('a close deadline beats a stale task, which beats a missed habit', () => {
    const urgent = { ...open, deadlineAt: TUE('12:00').toISOString() };
    expect(sit(TUE('10:00'), { priorities: [urgent], habits: [], stale, missed })).toBe(
      'momentDeadline',
    );
    const m = coachOfMoment(TUE('10:00'), s, { priorities: [open], habits: [], stale, missed });
    expect(m).toMatchObject({
      situation: 'stale1',
      tone: 'insist',
      target: { kind: 'task', id: 't9' },
    });
    expect(m!.text).toContain('9 jours');
    const h = coachOfMoment(TUE('10:00'), s, { priorities: [open], habits: [], missed });
    expect(h).toMatchObject({ situation: 'missed1', target: { kind: 'habit', id: 'h1' } });
    expect(h!.text).toContain('2 jours');
    const routine = { ...missed, kind: 'routine' as const, everyDay: false };
    const r = coachOfMoment(TUE('10:00'), s, { priorities: [open], habits: [], missed: routine });
    expect(r!.target).toBeUndefined();
    expect(r!.text).toContain('2 fois');
  });

  test('a missed habit beats no priority; no priority waits for two hours after the morning', () => {
    const today = { total: 3, done: 0 };
    expect(sit(TUE('10:00'), { priorities: [], habits: [], missed, today })).toBe('missed1');
    expect(sit(TUE('10:00'), { priorities: [], habits: [], today })).toBe('noPriority');
    expect(sit(TUE('09:59'), { priorities: [], habits: [], today })).not.toBe('noPriority');
    expect(sit(TUE('14:00'), { priorities: [], habits: [], today })).toBe('noPriority');
    expect(sit(TUE('10:00'), { priorities: [], habits: [], today: { total: 0, done: 0 } })).toBe(
      undefined,
    );
  });

  test('a priority late in the afternoon beats nothing done; nothing done at noon beats the morning', () => {
    const today = { total: 3, done: 0 };
    expect(sit(TUE('14:00'), { priorities: [open], habits: [], today })).toBe('momentPriorityLate');
    expect(sit(TUE('12:30'), { priorities: [open], habits: [], today })).toBe('nothingDone');
    expect(sit(TUE('11:59'), { priorities: [open], habits: [], today })).toBe('momentMorning');
  });

  test('a streak at stake beats a milestone, which beats the sleeping task', () => {
    const done = { ...open, done: true };
    const seven = { id: 'h2', name: 'Courir', streak: 7, done: true };
    const atStake = { id: 'h3', name: 'Lire', streak: 4, done: false };
    expect(sit(MON('18:00'), { priorities: [done], habits: [atStake, seven], sleepy })).toBe(
      'momentStreak',
    );
    const m = coachOfMoment(MON('18:00'), s, { priorities: [done], habits: [seven], sleepy });
    expect(m).toMatchObject({ situation: 'milestone', tone: 'calm' });
    expect(m!.text).toContain('7 jours');
    expect(
      sit(MON('18:00'), { priorities: [done], habits: [{ ...seven, streak: 8 }], sleepy }),
    ).toBe('sleepy');
  });

  test('the sleeping task only on Mondays, before the comeback, which beats the morning', () => {
    const yesterday = { total: 4, done: 1 };
    const m = coachOfMoment(MON('09:00'), s, { priorities: [open], habits: [], sleepy, yesterday });
    expect(m).toMatchObject({ situation: 'sleepy', target: { kind: 'task', id: 't5' } });
    expect(sit(TUE('09:00'), { priorities: [open], habits: [], sleepy, yesterday })).toBe(
      'comeback',
    );
    expect(
      sit(TUE('09:00'), { priorities: [open], habits: [], yesterday: { total: 5, done: 2 } }),
    ).toBe('momentMorning');
    expect(sit(TUE('14:00'), { priorities: [], habits: [], yesterday })).toBe(undefined);
  });
});

describe('« Maintenant »', () => {
  const s = DEFAULT_SETTINGS;
  const T = (hhmm: string) => zonedInstant('2026-12-15', hhmm, 'Europe/Paris');
  const c = (
    id: string,
    estimateMin: number | null,
    p: { isPriority?: boolean; stale?: boolean } = {},
  ) => ({
    id,
    title: id,
    estimateMin,
    isPriority: p.isPriority ?? false,
    stale: p.stale ?? false,
  });

  test('what fits before the next block', () => {
    const n = nowSuggestion(T('13:20'), s, {
      blocks: [{ time: '14:00', estimateMin: 60 }],
      candidates: [c('Rapport', 120), c('Banque', 15)],
    });
    expect(n?.taskId).toBe('Banque');
    expect(n!.text).toMatch(/^Maintenant : Banque \(15 min\)/);
    expect(n!.text).toContain('40 min');
    expect(n!.text).toContain('14 h');
  });

  test('nothing while a block runs, or with less than 15 min free', () => {
    const cands = [c('Banque', 15)];
    expect(
      nowSuggestion(T('13:20'), s, {
        blocks: [{ time: '13:00', estimateMin: 30 }],
        candidates: cands,
      }),
    ).toBeNull();
    expect(
      nowSuggestion(T('13:20'), s, {
        blocks: [{ time: '13:30', estimateMin: 30 }],
        candidates: cands,
      }),
    ).toBeNull();
    expect(nowSuggestion(T('23:00'), s, { blocks: [], candidates: cands })).toBeNull();
  });

  test('a task with no length counts 30 min', () => {
    const blocks = (time: string) => [{ time, estimateMin: 30 }];
    expect(
      nowSuggestion(T('13:00'), s, { blocks: blocks('13:30'), candidates: [c('Mail', null)] })
        ?.taskId,
    ).toBe('Mail');
    expect(
      nowSuggestion(T('13:05'), s, { blocks: blocks('13:30'), candidates: [c('Mail', null)] }),
    ).toBeNull();
  });

  test('a stale task first, then a priority, then the longest that fits', () => {
    const blocks = [{ time: '15:00', estimateMin: 30 }];
    const all = [
      c('Long', 90),
      c('Prio', 20, { isPriority: true }),
      c('Vieux', 45, { stale: true }),
      c('Trop', 180),
    ];
    expect(nowSuggestion(T('13:00'), s, { blocks, candidates: all })?.taskId).toBe('Vieux');
    expect(
      nowSuggestion(T('13:00'), s, { blocks, candidates: all.filter((x) => !x.stale) })?.taskId,
    ).toBe('Prio');
    expect(nowSuggestion(T('13:00'), s, { blocks, candidates: [all[0], all[3]] })?.taskId).toBe(
      'Long',
    );
  });

  test('with no block left, until the quiet hours', () => {
    const n = nowSuggestion(T('20:00'), s, { blocks: [], candidates: [c('Lire', 60)] });
    expect(n!.text).toContain('22 h');
    expect(n!.text).toContain('2 h');
  });
});

test('on Today too, a task flagged for its postpones counts them', () => {
  const m = coachOfMoment(zonedInstant('2026-12-15', '10:00', 'Europe/Paris'), DEFAULT_SETTINGS, {
    priorities: [],
    habits: [],
    stale: { id: 't1', title: 'Devis', days: 1, level: 1, postponed: 4 },
  });
  expect(m).toMatchObject({ situation: 'pushed', target: { kind: 'task', id: 't1' } });
  expect(m!.text).toContain('4 fois');
});

describe('cleanup (issues #36 and 6.2)', () => {
  const s = DEFAULT_SETTINGS;
  const T = (hhmm: string) => zonedInstant('2026-12-15', hhmm, 'Europe/Paris');
  const banque = { id: 'b', title: 'Banque', estimateMin: 30, isPriority: false, stale: false };

  test('a task that is not a priority, due in less than 3 hours, comes first too', () => {
    const m = coachOfMoment(T('16:00'), s, {
      priorities: [],
      tasks: [{ title: 'Devis', deadlineAt: T('18:00').toISOString(), done: false }],
      habits: [],
    });
    expect(m).toMatchObject({ situation: 'momentDeadline' });
    expect(m!.text).toContain('Devis');
  });

  test('« Maintenant » shows when the quiet hours start after midnight', () => {
    const late = { ...s, quietStart: '00:30', quietEnd: '07:00' };
    const n = nowSuggestion(T('21:00'), late, { blocks: [], candidates: [banque] });
    expect(n?.taskId).toBe('b');
    expect(n!.text).toContain('minuit');
  });

  test('« Maintenant » shows when the quiet hours are off', () => {
    const off = { ...s, quietStart: '22:00', quietEnd: '22:00' };
    const n = nowSuggestion(T('22:30'), off, { blocks: [], candidates: [banque] });
    expect(n?.taskId).toBe('b');
  });
});
