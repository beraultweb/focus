import { renderHook, waitFor } from '@testing-library/react';
import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { useSession, type SessionClient } from './useSession';

function client(getSession: () => Promise<unknown>) {
  let listener: ((event: string, s: unknown) => void) | null = null;
  const c = {
    auth: {
      getSession: vi.fn(getSession),
      onAuthStateChange: vi.fn((cb: (event: string, s: unknown) => void) => {
        listener = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }),
    },
    emit: (event: string, s: unknown) => listener?.(event, s),
  };
  return c as unknown as SessionClient & { emit: typeof c.emit };
}

beforeEach(() => localStorage.clear());

test('a valid session gives the user id and remembers it', async () => {
  const c = client(async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }));
  const { result } = renderHook(() => useSession(c));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.userId).toBe('u1');
});

test('offline with an expired token keeps the last user signed in', async () => {
  const online = client(async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }));
  const first = renderHook(() => useSession(online));
  await waitFor(() => expect(first.result.current.userId).toBe('u1'));
  first.unmount();

  const offline = client(async () => ({
    data: { session: null },
    error: new AuthRetryableFetchError('Failed to fetch', 0),
  }));
  const { result } = renderHook(() => useSession(offline));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.userId).toBe('u1');
});

test('no session and no network error means signed out', async () => {
  localStorage.setItem('focus.lastUserId', 'u1');
  const c = client(async () => ({ data: { session: null }, error: null }));
  const { result } = renderHook(() => useSession(c));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.userId).toBeNull();
});

test('an explicit sign-out forgets the user', async () => {
  const c = client(async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }));
  const { result } = renderHook(() => useSession(c));
  await waitFor(() => expect(result.current.userId).toBe('u1'));
  c.emit('SIGNED_OUT', null);
  await waitFor(() => expect(result.current.userId).toBeNull());
  expect(localStorage.getItem('focus.lastUserId')).toBeNull();
});
