import { useCallback, useEffect, useState } from 'react';
import { canEnablePush } from '../push/device';
import {
  enablePush,
  pushState,
  sendTestPush,
  type EnableResult,
  type PushState,
} from '../push/push';
import { Button, CoachMessage } from '../ui/encre';

const HIDDEN = 'focus.pushCardHidden';

/** What to say when enabling did not work; null when there is nothing to say. */
function failureText(result: EnableResult | null): string | null {
  if (result === 'unconfigured')
    return "Les rappels ne sont pas encore branchés sur le serveur : suis l'étape 9 du guide de déploiement.";
  if (result === 'error') return "L'activation a échoué. Vérifie ta connexion et réessaie.";
  return null;
}

/** The device's push state, null while it is read. */
export function usePushState(): [PushState | null, () => void] {
  const [state, setState] = useState<PushState | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    void pushState().then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, [tick]);
  return [state, useCallback(() => setTick((n) => n + 1), [])];
}

/** On Today, in the installed app on iPhone, until the reminders are on or Evan says later. */
export function PushCard() {
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN) === '1');
  const [state, refresh] = usePushState();
  const [result, setResult] = useState<EnableResult | null>(null);
  if (hidden || !canEnablePush() || state !== 'off') return null;
  return (
    <CoachMessage
      from="Coach"
      actions={[
        {
          label: 'Activer les rappels',
          onClick: async () => {
            setResult(await enablePush());
            refresh();
          },
        },
        {
          label: 'Plus tard',
          onClick: () => {
            localStorage.setItem(HIDDEN, '1');
            setHidden(true);
          },
        },
      ]}
    >
      {failureText(result) ?? 'Active les rappels pour que je puisse te relancer.'}
    </CoachMessage>
  );
}

const STATE_TEXT: Record<Exclude<PushState, 'unsupported'>, string> = {
  on: 'Activées',
  denied: 'Refusées : autorise Focus dans Réglages iOS > Notifications',
  off: 'Pas encore activées',
};

/** The « Notifications » row of Réglages > Rappels. */
export function PushSetting() {
  const [state, refresh] = usePushState();
  const [result, setResult] = useState<EnableResult | null>(null);
  const [test, setTest] = useState<'ok' | 'fail' | null>(null);
  if (state === null) return null;
  if (state === 'unsupported') {
    return <p className="app-muted">Les rappels arrivent sur l'iPhone, dans l'app installée.</p>;
  }
  return (
    <div className="app-push">
      <div className="app-time-field">
        <span>Notifications</span>
        <span className="app-muted">{STATE_TEXT[state]}</span>
      </div>
      {state === 'off' ? (
        <Button
          variant="secondary"
          onClick={async () => {
            setResult(await enablePush());
            refresh();
          }}
        >
          Activer les rappels
        </Button>
      ) : null}
      {state === 'on' ? (
        <Button
          variant="secondary"
          onClick={async () => setTest((await sendTestPush()) ? 'ok' : 'fail')}
        >
          Envoyer une notification de test
        </Button>
      ) : null}
      {failureText(result) ? (
        <p className="app-error" role="alert">
          {failureText(result)}
        </p>
      ) : null}
      {test ? (
        <p className="app-muted" role="status">
          {test === 'ok' ? 'Envoyée.' : "Échec de l'envoi."}
        </p>
      ) : null}
    </div>
  );
}
