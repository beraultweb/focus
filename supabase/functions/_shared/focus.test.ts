import {
  focusDoneS,
  focusState,
  makeLinkCode,
  parseLinkCode,
  siteDomain,
  tokenHash,
  type FocusSessionCore,
} from './focus.ts';

const at = (hhmm: string) => new Date(`2026-12-07T${hhmm}:00Z`);
const iso = (hhmm: string) => at(hhmm).toISOString();

function session(over: Partial<FocusSessionCore> = {}): FocusSessionCore {
  return {
    id: 'f1',
    taskIds: ['t1'],
    plannedMin: 25,
    breakMin: 5,
    startedAt: iso('10:00'),
    endsAt: iso('10:25'),
    pausedAt: null,
    focusS: 0,
    status: 'running',
    outcomeNote: null,
    deletedAt: null,
    ...over,
  };
}

describe('focusState', () => {
  test('a running session is in focus until its end', () => {
    const s = focusState(session(), at('10:10'));
    expect(s).toMatchObject({ phase: 'focus', remainingS: 15 * 60, needsOutcome: false });
    expect(s.phaseEndsAt).toEqual(at('10:25'));
  });

  test('after the focus time comes the break, and the outcome is asked', () => {
    const s = focusState(session(), at('10:27'));
    expect(s).toMatchObject({ phase: 'break', remainingS: 0, needsOutcome: true });
    expect(s.phaseEndsAt).toEqual(at('10:30'));
  });

  test('after the break the session is over', () => {
    const s = focusState(session(), at('10:30'));
    expect(s).toMatchObject({ phase: 'over', phaseEndsAt: null, needsOutcome: true });
  });

  test('a break of 0 minutes goes straight to over and asks for the outcome', () => {
    const s = focusState(session({ breakMin: 0 }), at('10:25'));
    expect(s).toMatchObject({ phase: 'over', phaseEndsAt: null, needsOutcome: true });
  });

  test('remaining time is frozen during a pause', () => {
    const paused = session({ status: 'paused', pausedAt: iso('10:10') });
    const s = focusState(paused, at('10:13'));
    expect(s).toMatchObject({ phase: 'paused', remainingS: 15 * 60, autoResumed: false });
    expect(s.phaseEndsAt).toEqual(at('10:15'));
  });

  test('a pause older than 5 minutes is a resumed session ending 5 minutes later', () => {
    const paused = session({ status: 'paused', pausedAt: iso('10:10') });
    const s = focusState(paused, at('10:16'));
    expect(s).toMatchObject({ phase: 'focus', autoResumed: true, remainingS: 14 * 60 });
    expect(s.phaseEndsAt).toEqual(at('10:30'));
    expect(s.focusEndsAt).toEqual(at('10:30'));
  });

  test('a done session is in its break, then over, and asks nothing more', () => {
    const done = session({ status: 'done', focusS: 1500 });
    expect(focusState(done, at('10:27'))).toMatchObject({ phase: 'break', needsOutcome: false });
    expect(focusState(done, at('10:31'))).toMatchObject({ phase: 'over', needsOutcome: false });
  });

  test('a stopped or deleted session is over', () => {
    expect(focusState(session({ status: 'stopped' }), at('10:05')).phase).toBe('over');
    expect(focusState(session({ deletedAt: iso('10:05') }), at('10:06')).phase).toBe('over');
    expect(focusState(session({ status: 'stopped' }), at('10:05')).needsOutcome).toBe(false);
  });
});

test('focusDoneS counts the time done, pauses excluded', () => {
  // Started 10:00 for 25 min, paused 10:10–10:13: the end moved to 10:28.
  const s = session({ endsAt: iso('10:28') });
  expect(focusDoneS(s, at('10:20'))).toBe(1020);
  expect(focusDoneS(session({ status: 'paused', pausedAt: iso('10:10') }), at('10:12'))).toBe(600);
  expect(focusDoneS(session({ status: 'stopped', focusS: 420 }), at('11:00'))).toBe(420);
  expect(focusDoneS(session(), at('11:00'))).toBe(1500);
});

test('siteDomain normalizes URLs', () => {
  expect(siteDomain('https://www.YouTube.com/watch?v=1')).toBe('youtube.com');
  expect(siteDomain('m.youtube.com')).toBe('m.youtube.com');
  expect(siteDomain('youtube.com/')).toBe('youtube.com');
  expect(siteDomain('  Reddit.com:443/r/x ')).toBe('reddit.com');
  expect(siteDomain('hello')).toBeNull();
  expect(siteDomain('')).toBeNull();
  expect(siteDomain('not a site.com')).toBeNull();
});

describe('link code', () => {
  const url = 'https://abcd.supabase.co';
  test('a link code round-trips', () => {
    expect(parseLinkCode(makeLinkCode(url, 'tok_EN-123'))).toEqual({
      projectUrl: url,
      token: 'tok_EN-123',
    });
  });
  test('a pasted code with spaces and newlines still parses', () => {
    const code = makeLinkCode(url, 'abc');
    expect(parseLinkCode(`  ${code.slice(0, 10)}\n${code.slice(10)} \n`)).toEqual({
      projectUrl: url,
      token: 'abc',
    });
  });
  test('garbage gives null', () => {
    expect(parseLinkCode('hello')).toBeNull();
    expect(parseLinkCode('focus.!!!.abc')).toBeNull();
    expect(parseLinkCode(`focus.${btoa('ftp://x')}.abc`)).toBeNull();
  });
});

test('tokenHash is the hex SHA-256', async () => {
  expect(await tokenHash('abc')).toBe(
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
});

test('a blocked site is a real domain name', () => {
  expect(siteDomain('youtube.com.')).toBe('youtube.com');
  for (const bad of ['a..com', '-a.com', 'a-.com', 'a.-b.com', '.com', 'com.'])
    expect(siteDomain(bad), bad).toBeNull();
  expect(siteDomain('my-site.co.uk')).toBe('my-site.co.uk');
});
