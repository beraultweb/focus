import type { FocusStatusBody } from '../../supabase/functions/_shared/focusStatus.ts';
import { allowedFor, fetchStatus, nextStatus } from './poll.ts';

const NOW = new Date('2026-12-07T10:10:00Z');
const body = (over: Partial<FocusStatusBody> = {}): FocusStatusBody => ({
  phase: 'focus',
  phaseEndsAt: '2026-12-07T10:25:00Z',
  sessionId: 'f1',
  taskTitle: 'Dossier',
  blockedSites: ['youtube.com'],
  ...over,
});

test('a refused token clears everything', () => {
  expect(nextStatus(body(), { ok: false, unauthorized: true }, NOW)).toBeNull();
});

test('a failed poll keeps the last status only until its end', () => {
  const failed = { ok: false, unauthorized: false } as const;
  expect(nextStatus(body(), failed, NOW)).toEqual(body());
  expect(nextStatus(body(), failed, new Date('2026-12-07T10:25:00Z'))).toBeNull();
  expect(nextStatus(null, failed, NOW)).toBeNull();
  expect(nextStatus(body(), { ok: true, body: body({ phase: 'none' }) }, NOW)).toEqual(
    body({ phase: 'none' }),
  );
});

test('a new session forgets the sites allowed in the last one', () => {
  const stored = { sessionId: 'f1', domains: ['youtube.com'] };
  expect(allowedFor('f1', stored)).toEqual(['youtube.com']);
  expect(allowedFor('f2', stored)).toEqual([]);
  expect(allowedFor(null, stored)).toEqual([]);
  expect(allowedFor('f1', null)).toEqual([]);
});

test('the status is asked with the token header', async () => {
  const fetchFn = vi.fn(async () => new Response(JSON.stringify(body()), { status: 200 }));
  const link = { projectUrl: 'https://abcd.supabase.co', token: 'tok' };
  expect(await fetchStatus(link, fetchFn)).toEqual({ ok: true, body: body() });
  expect(fetchFn).toHaveBeenCalledWith('https://abcd.supabase.co/functions/v1/focus-status', {
    headers: { 'x-focus-token': 'tok' },
    cache: 'no-store',
    signal: expect.any(AbortSignal),
  });
  const refused = vi.fn(async () => new Response('{}', { status: 401 }));
  expect(await fetchStatus(link, refused)).toEqual({ ok: false, unauthorized: true });
  const down = vi.fn(async () => {
    throw new TypeError('Failed to fetch');
  });
  expect(await fetchStatus(link, down)).toEqual({ ok: false, unauthorized: false });
});

test('a status request that hangs gives up as a failure', async () => {
  const fetchFn = vi.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) =>
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
      ),
  ) as unknown as typeof fetch;
  const link = { projectUrl: 'https://abcd.supabase.co', token: 'tok' };
  expect(await fetchStatus(link, fetchFn, 20)).toEqual({ ok: false, unauthorized: false });
});
