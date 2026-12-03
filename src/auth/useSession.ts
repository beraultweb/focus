import { isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export type SessionClient = Pick<SupabaseClient, 'auth'>;

const KEY = 'focus.lastUserId';

/**
 * The signed-in user's id. Offline with an expired access token, supabase-js returns no session
 * (it cannot refresh): we then keep the last known user so the app still opens on local data.
 * The token is refreshed automatically once the network is back. Only an explicit sign-out,
 * or "no session" without a network error, signs the user out.
 */
export function useSession(client: SessionClient = supabase): {
  userId: string | null;
  loading: boolean;
} {
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const remember = (id: string) => {
      localStorage.setItem(KEY, id);
      setUserId(id);
    };
    const forget = () => {
      localStorage.removeItem(KEY);
      setUserId(null);
    };

    client.auth.getSession().then(({ data, error }) => {
      if (data.session) remember(data.session.user.id);
      else if (error && isAuthRetryableFetchError(error) && localStorage.getItem(KEY))
        setUserId(localStorage.getItem(KEY));
      else forget();
      setLoading(false);
    });

    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (session) remember(session.user.id);
      else if (event === 'SIGNED_OUT') forget();
    });
    return () => data.subscription.unsubscribe();
  }, [client]);

  return { userId, loading };
}
