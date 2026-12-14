// What the Chrome extension asks every 30 seconds: is a focus session on, until when, and which
// sites to block. The extension proves itself with its token; only the token's hash is stored.
import { focusState, tokenHash, type FocusPhase, type FocusSessionCore } from './focus.ts';

export interface FocusStatusBody {
  phase: FocusPhase | 'none';
  phaseEndsAt: string | null;
  sessionId: string | null;
  taskTitle: string | null;
  blockedSites: string[];
}

export interface FocusStatusStore {
  /** The user who linked the computer with this token hash, or null. */
  userForHash(hash: string): Promise<string | null>;
  /** Notes when the computer last asked. */
  touch(hash: string, now: Date): Promise<void>;
  currentSession(userId: string, now: Date): Promise<FocusSessionCore | null>;
  taskTitle(userId: string, id: string): Promise<string | null>;
  blockedSites(userId: string): Promise<string[]>;
}

export async function focusStatus(
  token: string | null,
  now: Date,
  store: FocusStatusStore,
): Promise<{ status: 200 | 401; body: FocusStatusBody | null }> {
  if (!token) return { status: 401, body: null };
  const hash = await tokenHash(token);
  const userId = await store.userForHash(hash);
  if (!userId) return { status: 401, body: null };
  await store.touch(hash, now);

  const [session, blockedSites] = await Promise.all([
    store.currentSession(userId, now),
    store.blockedSites(userId),
  ]);
  const state = session ? focusState(session, now) : null;
  if (!session || !state || state.phase === 'over') {
    return {
      status: 200,
      body: { phase: 'none', phaseEndsAt: null, sessionId: null, taskTitle: null, blockedSites },
    };
  }
  const first = session.taskIds[0];
  return {
    status: 200,
    body: {
      phase: state.phase,
      phaseEndsAt: state.phaseEndsAt?.toISOString() ?? null,
      sessionId: session.id,
      taskTitle: first ? await store.taskTitle(userId, first) : null,
      blockedSites,
    },
  };
}
