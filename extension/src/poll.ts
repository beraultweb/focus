// Asking Focus what is going on, and what to keep when the answer does not come.
import type { FocusStatusBody } from '../../supabase/functions/_shared/focusStatus.ts';

export type StoredStatus = FocusStatusBody;

export interface Link {
  projectUrl: string;
  token: string;
}

export type PollResult = { ok: true; body: FocusStatusBody } | { ok: false; unauthorized: boolean };

/** A network that hangs (captive portal, weak Wi-Fi) counts as no answer after `timeoutMs`. */
export async function fetchStatus(
  link: Link,
  fetchFn: typeof fetch = fetch,
  timeoutMs = 10_000,
): Promise<PollResult> {
  try {
    const res = await fetchFn(`${link.projectUrl}/functions/v1/focus-status`, {
      headers: { 'x-focus-token': link.token },
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 401) return { ok: false, unauthorized: true };
    if (!res.ok) return { ok: false, unauthorized: false };
    return { ok: true, body: (await res.json()) as FocusStatusBody };
  } catch {
    return { ok: false, unauthorized: false };
  }
}

/**
 * A refused token clears the status. Without an answer (offline, server down), the last status
 * holds until the end of its phase, never longer: a session cannot block sites forever.
 */
export function nextStatus(
  prev: StoredStatus | null,
  result: PollResult,
  now: Date,
): StoredStatus | null {
  if (result.ok) return result.body;
  if (result.unauthorized) return null;
  if (prev?.phaseEndsAt && Date.parse(prev.phaseEndsAt) > now.getTime()) return prev;
  return null;
}

/** Sites let through belong to one session: a new session blocks them again. */
export function allowedFor(
  sessionId: string | null,
  stored: { sessionId: string; domains: string[] } | null,
): string[] {
  return sessionId && stored?.sessionId === sessionId ? stored.domains : [];
}
