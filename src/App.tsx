import { useEffect } from 'react';
import { InstallGate } from './app/InstallGuide';
import { Shell } from './app/Shell';
import { SignIn } from './auth/SignIn';
import { isConfigured, supabase } from './auth/supabase';
import { useSession } from './auth/useSession';
import { supabaseBackend } from './sync/backend';
import { startSync } from './sync/engine';
import { stopSuperseded } from './data/focus';
import { syncTimezone } from './data/settings';
import { refreshPushSubscription } from './push/push';

export default function App() {
  const { userId, loading } = useSession();

  useEffect(() => {
    if (!userId) return;
    void refreshPushSubscription();
    let zoneChecked = false;
    return startSync(supabaseBackend(supabase), () => userId, {
      // Once the account's settings are on the device, never before.
      onPulled: () => {
        // A focus session started elsewhere may have replaced one running here.
        void stopSuperseded();
        if (zoneChecked) return;
        zoneChecked = true;
        void syncTimezone();
      },
    });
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
  return <InstallGate>{userId ? <Shell /> : <SignIn />}</InstallGate>;
}
