import { SignIn } from './auth/SignIn';
import { isConfigured } from './auth/supabase';
import { useSession } from './auth/useSession';

export default function App() {
  const { session, loading } = useSession();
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
  return (
    <main className="en-screen">
      <h1>Aujourd'hui</h1>
    </main>
  );
}
