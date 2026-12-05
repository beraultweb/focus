import { useState } from 'react';
import { version } from '../../package.json';
import { signOut } from '../auth/signOut';
import { Button, SegmentedControl } from '../ui/encre';
import { loadTheme, setTheme, type ThemePreference } from '../ui/theme';
import { Sheet } from './Sheet';

const THEMES = [
  { value: 'system', label: 'Système' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
];

export const PENDING_TEXT =
  "Des modifications attendent d'être envoyées. Reconnecte-toi au réseau d'abord.";

/** Device preferences (account settings arrive in phase 3), sign-out and the app version. */
export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const [theme, setThemeState] = useState<ThemePreference>(loadTheme);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);

  return (
    <Sheet label="Réglages" onClose={onClose}>
      <div className="app-field">
        <span className="app-field-label">Apparence</span>
        <SegmentedControl
          label="Apparence"
          block
          options={THEMES}
          value={theme}
          onChange={(v) => {
            setThemeState(v as ThemePreference);
            setTheme(v as ThemePreference);
          }}
        />
      </div>

      <div className="app-field">
        <span className="app-field-label">Compte</span>
        {confirming ? (
          <>
            <p className="app-muted">
              Les données de cet appareil seront effacées. Elles restent sur ton compte et
              reviennent quand tu te reconnectes.
            </p>
            <div className="app-row">
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                Annuler
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  if ((await signOut()) === 'pending') {
                    setPending(true);
                    setConfirming(false);
                  }
                }}
              >
                Oui, me déconnecter
              </Button>
            </div>
          </>
        ) : (
          <Button
            variant="secondary"
            onClick={() => {
              setPending(false);
              setConfirming(true);
            }}
          >
            Se déconnecter
          </Button>
        )}
        {pending ? (
          <p className="app-error" role="alert">
            {PENDING_TEXT}
          </p>
        ) : null}
      </div>

      <p className="app-muted app-version">Focus {version}</p>
    </Sheet>
  );
}
