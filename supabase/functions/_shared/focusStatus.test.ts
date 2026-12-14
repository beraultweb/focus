import type { FocusSessionCore } from './focus.ts';
import { tokenHash } from './focus.ts';
import { focusStatus, type FocusStatusStore } from './focusStatus.ts';

const NOW = new Date('2026-12-07T10:10:00Z');
const TOKEN = 'tok_abc';

function fakeStore(session: FocusSessionCore | null) {
  const touched: string[] = [];
  const store: FocusStatusStore = {
    async userForHash(hash) {
      return hash === (await tokenHash(TOKEN)) ? 'u1' : null;
    },
    async touch(hash) {
      touched.push(hash);
    },
    async currentSession(userId) {
      return userId === 'u1' ? session : null;
    },
    async taskTitle(userId, id) {
      return userId === 'u1' && id === 't1' ? 'Dossier' : null;
    },
    async blockedSites() {
      return ['youtube.com', 'reddit.com'];
    },
  };
  return { store, touched };
}

const running: FocusSessionCore = {
  id: 'f1',
  taskIds: ['t1', 't2'],
  plannedMin: 25,
  breakMin: 5,
  startedAt: '2026-12-07T10:00:00Z',
  endsAt: '2026-12-07T10:25:00Z',
  pausedAt: null,
  focusS: 0,
  status: 'running',
  outcomeNote: null,
  deletedAt: null,
};

test('no token or an unknown token is refused', async () => {
  const { store, touched } = fakeStore(running);
  expect(await focusStatus(null, NOW, store)).toEqual({ status: 401, body: null });
  expect(await focusStatus('', NOW, store)).toEqual({ status: 401, body: null });
  expect(await focusStatus('other', NOW, store)).toEqual({ status: 401, body: null });
  expect(touched).toEqual([]);
});

test('a linked computer gets the phase, its end, the first task and the blocked sites', async () => {
  const { store } = fakeStore(running);
  expect(await focusStatus(TOKEN, NOW, store)).toEqual({
    status: 200,
    body: {
      phase: 'focus',
      phaseEndsAt: '2026-12-07T10:25:00.000Z',
      sessionId: 'f1',
      taskTitle: 'Dossier',
      blockedSites: ['youtube.com', 'reddit.com'],
    },
  });
});

test('with no session the phase is none', async () => {
  for (const session of [null, { ...running, status: 'stopped' as const }]) {
    const { store } = fakeStore(session);
    expect((await focusStatus(TOKEN, NOW, store)).body).toEqual({
      phase: 'none',
      phaseEndsAt: null,
      sessionId: null,
      taskTitle: null,
      blockedSites: ['youtube.com', 'reddit.com'],
    });
  }
});

test('the computer is marked as seen', async () => {
  const { store, touched } = fakeStore(running);
  await focusStatus(TOKEN, NOW, store);
  expect(touched).toEqual([await tokenHash(TOKEN)]);
});
