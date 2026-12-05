export type ThemePreference = 'system' | 'light' | 'dark';

/** Sets data-theme on <html>. With 'system', follows prefers-color-scheme live. Returns an unsubscribe. */
export function applyTheme(pref: ThemePreference): () => void {
  const root = document.documentElement;
  if (pref !== 'system') {
    root.dataset.theme = pref;
    return () => {};
  }
  const mql = window.matchMedia('(prefers-color-scheme: dark)');
  const set = (dark: boolean) => {
    root.dataset.theme = dark ? 'dark' : 'light';
  };
  set(mql.matches);
  const onChange = (e: { matches: boolean }) => set(e.matches);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

const THEME_KEY = 'focus.theme';
let stopTheme: () => void = () => {};

/** The theme chosen on this device ('system' until one is chosen). */
export function loadTheme(): ThemePreference {
  const v = localStorage.getItem(THEME_KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

/** Applies a theme and remembers it on this device. */
export function setTheme(pref: ThemePreference): void {
  if (pref === 'system') localStorage.removeItem(THEME_KEY);
  else localStorage.setItem(THEME_KEY, pref);
  stopTheme();
  stopTheme = applyTheme(pref);
}

/** At start-up: applies the theme remembered on this device. */
export function startTheme(): void {
  stopTheme();
  stopTheme = applyTheme(loadTheme());
}
