import { useState } from 'react';
import { version } from '../../package.json';
import { signOut } from '../auth/signOut';
import { updateSettings, useSettings } from '../data/settings';
import type { ReminderSettings, TimeKey } from '../../supabase/functions/_shared/settings.ts';
import { Button, SegmentedControl } from '../ui/encre';
import { loadTheme, setTheme, type ThemePreference } from '../ui/theme';
import { FocusSettings } from './FocusSettings';
import { PushSetting } from './PushCard';
import { Sheet } from './Sheet';

const THEMES = [
  { value: 'system', label: 'Système' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
];

const INSISTENCES = [
  { value: 'gentle', label: 'Doux' },
  { value: 'normal', label: 'Normal' },
  { value: 'kick', label: 'Coup de pied' },
];

const HOURS: Array<{ key: TimeKey; label: string }> = [
  { key: 'morningTime', label: 'Matin' },
  { key: 'afternoonTime', label: 'Après-midi' },
  { key: 'lateAfternoonTime', label: "Fin d'après-midi" },
  { key: 'prepTime', label: 'La veille, préparer avant' },
  { key: 'reviewTime', label: 'Bilan du soir' },
];

function TimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="app-time-field">
      <span>{label}</span>
      <input
        className="app-input"
        type="time"
        value={value}
        onChange={(e) => {
          if (e.target.value) onChange(e.target.value);
        }}
      />
    </label>
  );
}

/** Insistence, the hours of the reminders and the quiet hours, saved at once and synced. */
function RemindersSettings() {
  const s = useSettings();
  return (
    <div className="app-field">
      <span className="app-field-label">Rappels</span>
      <PushSetting />
      <SegmentedControl
        label="Insistance"
        block
        options={INSISTENCES}
        value={s.insistence}
        onChange={(v) => void updateSettings({ insistence: v as ReminderSettings['insistence'] })}
      />
      {HOURS.map(({ key, label }) => (
        <TimeField
          key={key}
          label={label}
          value={s[key]}
          onChange={(v) => void updateSettings({ [key]: v })}
        />
      ))}
      <TimeField
        label="Silence à partir de"
        value={s.quietStart}
        onChange={(v) => void updateSettings({ quietStart: v })}
      />
      <TimeField
        label="Fin du silence"
        value={s.quietEnd}
        onChange={(v) => void updateSettings({ quietEnd: v })}
      />
      <p className="app-muted">Fuseau horaire : {s.timezone}</p>
    </div>
  );
}

export const PENDING_TEXT =
  "Des modifications attendent d'être envoyées. Reconnecte-toi au réseau d'abord.";

/** Appearance (this device), reminder settings (synced), sign-out and the app version. */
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

      <RemindersSettings />

      <FocusSettings />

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
