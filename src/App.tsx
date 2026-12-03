import { useEffect } from 'react';
import { Shell } from './app/Shell';
import { SignIn } from './auth/SignIn';
import { isConfigured, supabase } from './auth/supabase';
import { useSession } from './auth/useSession';
import { supabaseBackend } from './sync/backend';
import { startSync } from './sync/engine';

export default function App() {
  const { session, loading } = useSession();
  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (!userId) return;
    return startSync(supabaseBackend(supabase), () => userId);
  }, [userId]);

  if (!isConfigured) {
    return (
      <div className="en-screen">
        <h1 className="app-headline">Configuration manquante</h1>
        <p className="app-muted">
          Renseigne VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY (voir .env.example).
        </p>
      </div>
    );
  }
  if (loading) return null;
  if (!session) return <SignIn />;
  return <Shell />;
}
