// What the extension keeps on this computer (chrome.storage.local).
import type { Link, StoredStatus } from './poll.ts';

export interface Allowed {
  sessionId: string;
  domains: string[];
}

export interface Stored {
  link: Link | null;
  status: StoredStatus | null;
  allowed: Allowed | null;
}

export async function load(): Promise<Stored> {
  const s = await chrome.storage.local.get(['link', 'status', 'allowed']);
  return {
    link: (s.link as Link | undefined) ?? null,
    status: (s.status as StoredStatus | undefined) ?? null,
    allowed: (s.allowed as Allowed | undefined) ?? null,
  };
}

export type Message = { type: 'poll' } | { type: 'allow'; domain: string };
