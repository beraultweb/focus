import { useEffect, useState, type FormEvent } from 'react';
import { siteDomain } from '../../supabase/functions/_shared/focus.ts';
import { isConfigured } from '../auth/supabase';
import { updateSettings, useSettings } from '../data/settings';
import { linkComputer, listLinks, unlink, type ExtensionLink } from '../focus/extensionLinks';
import { useNow } from '../lib/useToday';
import { Button, Chip } from '../ui/encre';

const GUIDES = 'https://github.com/beraultweb/focus/blob/main/docs/guides';
const OFFLINE = 'Impossible pour le moment. Vérifie ta connexion.';
const NAME_MAX = 60;

/** Sites blocked by the Chrome extension, the iPhone Shortcut's name, and linked computers. */
export function FocusSettings() {
  const s = useSettings();
  const [site, setSite] = useState('');
  const [siteError, setSiteError] = useState(false);
  const [name, setName] = useState<string | null>(null);

  function addSite(e: FormEvent) {
    e.preventDefault();
    const domain = siteDomain(site);
    if (!domain) {
      setSiteError(true);
      return;
    }
    setSiteError(false);
    setSite('');
    if (!s.blockedSites.includes(domain)) {
      void updateSettings({ blockedSites: [...s.blockedSites, domain] });
    }
  }

  function saveName() {
    if (name === null) return;
    const next = name.trim().slice(0, NAME_MAX) || 'Focus';
    setName(null);
    if (next !== s.iosShortcutName) void updateSettings({ iosShortcutName: next });
  }

  return (
    <fieldset className="app-field">
      <legend className="app-field-label">Focus</legend>
      <p className="app-muted">Sites bloqués sur l'ordinateur pendant une session.</p>
      <div className="app-chips app-focus-sites">
        {s.blockedSites.map((d) => (
          <Chip
            key={d}
            icon="x"
            aria-label={`Retirer ${d}`}
            onClick={() =>
              void updateSettings({ blockedSites: s.blockedSites.filter((x) => x !== d) })
            }
          >
            {d}
          </Chip>
        ))}
      </div>
      <form className="app-input-row" onSubmit={addSite}>
        <input
          className="app-input"
          aria-label="Site à bloquer"
          placeholder="exemple.com"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          value={site}
          onChange={(e) => {
            setSite(e.target.value);
            setSiteError(false);
          }}
        />
        <Button type="submit" variant="secondary">
          Ajouter
        </Button>
      </form>
      {siteError ? (
        <p className="app-error" role="alert">
          Ce n'est pas une adresse de site.
        </p>
      ) : null}

      <label className="app-field">
        <span className="app-subhead">Nom du Raccourci</span>
        <input
          className="app-input"
          maxLength={NAME_MAX}
          value={name ?? s.iosShortcutName}
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
        />
      </label>
      <p className="app-muted app-focus-guides">
        Mode d'emploi : <a href={`${GUIDES}/focus-iphone.md`}>sur iPhone</a> ·{' '}
        <a href={`${GUIDES}/focus-chrome.md`}>sur Chrome</a>
      </p>

      <Computers />
    </fieldset>
  );
}

function seen(lastSeenAt: string | null, now: Date): string {
  if (!lastSeenAt) return 'jamais vu';
  const min = Math.floor((now.getTime() - Date.parse(lastSeenAt)) / 60_000);
  if (min < 1) return "vu à l'instant";
  if (min < 60) return `vu il y a ${min} min`;
  if (min < 24 * 60) return `vu il y a ${Math.floor(min / 60)} h`;
  return `vu il y a ${Math.floor(min / (24 * 60))} j`;
}

function Computers() {
  const now = useNow();
  const [links, setLinks] = useState<ExtensionLink[] | null>(null);
  const [error, setError] = useState(false);
  const [naming, setNaming] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = () =>
    listLinks().then(
      (l) => {
        setLinks(l);
        setError(false);
      },
      () => setError(true),
    );

  useEffect(() => {
    if (isConfigured) void reload();
  }, []);

  if (!isConfigured) {
    return (
      <div className="app-field">
        <span className="app-subhead">Ordinateurs reliés</span>
        <p className="app-muted">Disponible une fois connecté.</p>
      </div>
    );
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      await reload();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-field">
      <span className="app-subhead">Ordinateurs reliés</span>
      {links?.length ? (
        <ul className="app-list app-focus-links">
          {links.map((l) => (
            <li key={l.id} className="app-focus-link">
              <span>
                <span>{l.label}</span>
                <span className="app-muted">{seen(l.lastSeenAt, now)}</span>
              </span>
              <Button
                variant="ghost"
                aria-label={`Délier ${l.label}`}
                disabled={busy}
                onClick={() => void run(() => unlink(l.id))}
              >
                Délier
              </Button>
            </li>
          ))}
        </ul>
      ) : links ? (
        <p className="app-muted">Aucun pour l'instant.</p>
      ) : null}

      {code ? (
        <div className="app-field">
          <p className="app-muted">
            Colle ce code dans l'extension Focus. Il ne s'affichera qu'une fois.
          </p>
          <code className="app-focus-code" aria-label="Code à coller">
            {code}
          </code>
          <div className="app-row">
            <Button
              variant="secondary"
              onClick={() =>
                void navigator.clipboard?.writeText(code).then(
                  () => setCopied(true),
                  () => setCopied(false),
                )
              }
            >
              {copied ? 'Copié' : 'Copier'}
            </Button>
            <Button
              onClick={() => {
                setCode(null);
                setCopied(false);
              }}
            >
              J'ai collé le code
            </Button>
          </div>
        </div>
      ) : naming !== null ? (
        <form
          className="app-input-row"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              setCode(await linkComputer(naming));
              setNaming(null);
            });
          }}
        >
          <input
            className="app-input"
            aria-label="Nom de l'ordinateur"
            maxLength={40}
            value={naming}
            onChange={(e) => setNaming(e.target.value)}
          />
          <Button type="submit" disabled={busy}>
            Créer le code
          </Button>
        </form>
      ) : (
        <Button variant="secondary" onClick={() => setNaming('Ordinateur')}>
          Relier un ordinateur
        </Button>
      )}
      {error ? (
        <p className="app-error" role="alert">
          {OFFLINE}
        </p>
      ) : null}
    </div>
  );
}
