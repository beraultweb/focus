import { useState, type ReactNode } from 'react';
import { isIphone, isStandalone } from '../push/device';
import { Button } from '../ui/encre';

const SKIPPED = 'focus.installGuideSkipped';

const STEPS = ['Touche Partager', "Choisis Sur l'écran d'accueil", 'Touche Ajouter'];

/** In Safari on iPhone, how to put Focus on the home screen: reminders only reach the installed app. */
export function InstallGuide({ onSkip }: { onSkip: () => void }) {
  return (
    <div className="en-screen app-signin">
      <h1 className="app-headline">Installe Focus sur ton iPhone</h1>
      <ol className="app-install-steps">
        {STEPS.map((step, i) => (
          <li key={step}>
            <span className="app-install-num" aria-hidden>
              {i + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
      <p className="app-muted">Les rappels ne marchent que depuis l'icône sur l'écran d'accueil.</p>
      <div className="app-actions">
        <Button variant="ghost" onClick={onSkip}>
          Continuer dans Safari
        </Button>
      </div>
    </div>
  );
}

/** Shows the guide instead of the app in Safari on iPhone, until it is installed or skipped. */
export function InstallGate({ children }: { children: ReactNode }) {
  const [skipped, setSkipped] = useState(() => localStorage.getItem(SKIPPED) === '1');
  if (skipped || !isIphone() || isStandalone()) return <>{children}</>;
  return (
    <InstallGuide
      onSkip={() => {
        localStorage.setItem(SKIPPED, '1');
        setSkipped(true);
      }}
    />
  );
}
