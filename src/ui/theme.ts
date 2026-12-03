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
