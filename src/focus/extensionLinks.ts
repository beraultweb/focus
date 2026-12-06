// The computers whose Chrome extension may read the current focus session. Online only: one
// row per computer in public.extension_tokens, holding the SHA-256 of its token, never the token.
import { makeLinkCode, tokenHash } from '../../supabase/functions/_shared/focus.ts';
import { supabase } from '../auth/supabase';

export interface ExtensionLink {
  id: string;
  label: string;
  createdAt: string;
  lastSeenAt: string | null;
}

const LABEL_MAX = 40;

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

export async function listLinks(): Promise<ExtensionLink[]> {
  const { data, error } = await supabase
    .from('extension_tokens')
    .select('id, label, created_at, last_seen_at')
    .order('created_at');
  fail(error);
  return ((data ?? []) as Array<Record<string, string | null>>).map((r) => ({
    id: r.id as string,
    label: r.label as string,
    createdAt: r.created_at as string,
    lastSeenAt: r.last_seen_at,
  }));
}

/** Creates a link and returns the code to paste in the extension. Shown once: only its hash stays. */
export async function linkComputer(label: string): Promise<string> {
  const token = newToken();
  const name = label.trim().slice(0, LABEL_MAX) || 'Ordinateur';
  const { error } = await supabase
    .from('extension_tokens')
    .insert({ token_hash: await tokenHash(token), label: name });
  fail(error);
  return makeLinkCode(import.meta.env.VITE_SUPABASE_URL as string, token);
}

export async function unlink(id: string): Promise<void> {
  const { error } = await supabase.from('extension_tokens').delete().eq('id', id);
  fail(error);
}
