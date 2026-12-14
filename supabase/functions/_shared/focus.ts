// Focus sessions: what phase a session is in, computed from its timestamps only, so the app,
// the Chrome extension's server function and the reminder cron always agree. Also the small
// helpers they share: blocked-site names, the extension link code and its hash.

export type FocusStatus = 'running' | 'paused' | 'done' | 'stopped';

/** A focus session as the rules need it (camelCase mirror of public.focus_sessions). */
export interface FocusSessionCore {
  id: string;
  taskIds: string[];
  plannedMin: number;
  breakMin: number;
  startedAt: string;
  endsAt: string; // planned end of the focus time, pushed back by each finished pause
  pausedAt: string | null;
  focusS: number; // focus seconds done, fixed when the session is done or stopped
  status: FocusStatus;
  outcomeNote: string | null;
  deletedAt: string | null;
}

/** A pause never lasts longer: after it, the session counts as resumed (decided by Evan). */
export const PAUSE_MAX_MS = 5 * 60_000;

export type FocusPhase = 'focus' | 'paused' | 'break' | 'over';

export interface FocusState {
  phase: FocusPhase;
  /** When the current phase ends; null once over. */
  phaseEndsAt: Date | null;
  /** Focus seconds left (frozen during a pause, 0 after the focus time). */
  remainingS: number;
  /** End of the focus time, an expired pause included. */
  focusEndsAt: Date;
  /** The focus time is over and « Qu'as-tu accompli ? » has not been answered. */
  needsOutcome: boolean;
  /** The stored pause has expired: the session is running again on its own. */
  autoResumed: boolean;
}

const MINUTE = 60_000;
const seconds = (ms: number) => Math.max(0, Math.round(ms / 1000));

export function focusState(s: FocusSessionCore, now: Date): FocusState {
  const t = now.getTime();
  let ends = Date.parse(s.endsAt);
  const open = s.status === 'running' || s.status === 'paused';
  const over = (needsOutcome: boolean): FocusState => ({
    phase: 'over',
    phaseEndsAt: null,
    remainingS: 0,
    focusEndsAt: new Date(ends),
    needsOutcome,
    autoResumed: false,
  });
  if (s.deletedAt || s.status === 'stopped') return over(false);

  let autoResumed = false;
  if (s.status === 'paused' && s.pausedAt) {
    const pausedAt = Date.parse(s.pausedAt);
    if (t < pausedAt + PAUSE_MAX_MS) {
      return {
        phase: 'paused',
        phaseEndsAt: new Date(pausedAt + PAUSE_MAX_MS),
        remainingS: seconds(ends - pausedAt),
        focusEndsAt: new Date(ends),
        needsOutcome: false,
        autoResumed: false,
      };
    }
    ends += PAUSE_MAX_MS;
    autoResumed = true;
  }

  if (open && t < ends) {
    return {
      phase: 'focus',
      phaseEndsAt: new Date(ends),
      remainingS: seconds(ends - t),
      focusEndsAt: new Date(ends),
      needsOutcome: false,
      autoResumed,
    };
  }
  const breakEnds = ends + s.breakMin * MINUTE;
  if (t < breakEnds) {
    return {
      phase: 'break',
      phaseEndsAt: new Date(breakEnds),
      remainingS: 0,
      focusEndsAt: new Date(ends),
      needsOutcome: open,
      autoResumed,
    };
  }
  return { ...over(open), autoResumed };
}

/** Focus seconds done so far, pauses excluded. */
export function focusDoneS(s: FocusSessionCore, now: Date): number {
  if (s.status === 'done' || s.status === 'stopped' || s.deletedAt) return s.focusS;
  const state = focusState(s, now);
  const left = state.phase === 'focus' || state.phase === 'paused' ? state.remainingS : 0;
  return Math.max(0, s.plannedMin * 60 - left);
}

export const DEFAULT_BLOCKED_SITES: readonly string[] = [
  'youtube.com',
  'instagram.com',
  'tiktok.com',
  'x.com',
  'twitter.com',
  'reddit.com',
  'facebook.com',
  'netflix.com',
  'twitch.tv',
];

/** « https://www.YouTube.com/watch?v=1 » → « youtube.com »; null when it is not a site. */
export function siteDomain(input: string): string | null {
  const text = input.trim().toLowerCase();
  if (!text || /\s/.test(text)) return null;
  let host: string;
  try {
    host = new URL(/^[a-z]+:\/\//.test(text) ? text : `https://${text}`).hostname;
  } catch {
    return null;
  }
  host = host.replace(/^www\./, '').replace(/\.$/, '');
  if (!/^[a-z0-9.-]+$/.test(host)) return null;
  const labels = host.split('.');
  if (labels.length < 2) return null;
  // Every part between dots: not empty, not starting or ending with a dash.
  if (labels.some((l) => !l || l.startsWith('-') || l.endsWith('-'))) return null;
  return host;
}

const toBase64Url = (text: string) =>
  btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function fromBase64Url(b64: string): string | null {
  try {
    const plain = b64.replace(/-/g, '+').replace(/_/g, '/');
    return atob(plain + '='.repeat((4 - (plain.length % 4)) % 4));
  } catch {
    return null;
  }
}

/** The code pasted in the extension: which project to ask, and the computer's token. */
export function makeLinkCode(projectUrl: string, token: string): string {
  return `focus.${toBase64Url(projectUrl)}.${token}`;
}

export function parseLinkCode(code: string): { projectUrl: string; token: string } | null {
  const parts = code.replace(/\s+/g, '').split('.');
  if (parts.length !== 3 || parts[0] !== 'focus') return null;
  const projectUrl = fromBase64Url(parts[1]);
  const token = parts[2];
  if (!projectUrl || !/^https?:\/\/[^\s/]+$/.test(projectUrl)) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
  return { projectUrl, token };
}

/** SHA-256 of the token, in hex: all the server ever keeps of it. */
export async function tokenHash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
