import type { SupabaseClient } from '@supabase/supabase-js';
import { useState, type FormEvent } from 'react';
import { Button } from '../ui/encre';
import { supabase } from './supabase';

export type AuthClient = Pick<SupabaseClient, 'auth'>;

const CODE_LENGTH = 6;

/** E-mail sign-in with a 6-digit code (a tapped link would open Safari, not the installed app). */
export function SignIn({ client = supabase }: { client?: AuthClient }) {
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await client.auth.signInWithOtp({ email: email.trim() });
    setBusy(false);
    if (err) setError("Impossible d'envoyer le code. Vérifie l'adresse et réessaie.");
    else setStep('code');
  }

  async function verify(token: string) {
    setBusy(true);
    setError(null);
    const { error: err } = await client.auth.verifyOtp({
      email: email.trim(),
      token,
      type: 'email',
    });
    setBusy(false);
    if (err) {
      setError('Code incorrect ou expiré. Réessaie.');
      setCode('');
    }
  }

  function onCode(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    if (digits.length === CODE_LENGTH) void verify(digits);
  }

  return (
    <div className="en-screen app-signin">
      <h1 className="app-headline">Focus</h1>
      {step === 'email' ? (
        <form onSubmit={sendCode} className="en-stack">
          <p className="app-muted">Entre ton e-mail, on t'envoie un code à 6 chiffres.</p>
          <label className="app-field">
            <span>E-mail</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <Button type="submit" size="lg" block disabled={busy || !email.trim()}>
            Recevoir un code
          </Button>
        </form>
      ) : (
        <div className="en-stack">
          <p className="app-muted">Code envoyé à {email}.</p>
          <label className="app-field">
            <span>Code reçu par e-mail</span>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={CODE_LENGTH}
              value={code}
              disabled={busy}
              onChange={(e) => onCode(e.target.value)}
              autoFocus
            />
          </label>
          <Button variant="ghost" onClick={() => setStep('email')}>
            Changer d'e-mail
          </Button>
        </div>
      )}
      {error ? (
        <p className="app-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
