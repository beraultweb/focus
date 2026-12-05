import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { createTask } from '../data/tasks';
import { localDate } from '../lib/dates';
import { appReload } from '../auth/signOut';
import { loadTheme } from '../ui/theme';
import { Shell } from './Shell';

const signOut = vi.hoisted(() => vi.fn(async () => ({ error: null })));
vi.mock('../auth/supabase', () => ({
  isConfigured: true,
  supabase: { auth: { signOut } },
}));

beforeEach(async () => {
  appReload.run = vi.fn();
  await db.delete();
  await db.open();
  localStorage.clear();
  signOut.mockClear();
});

async function openSettings() {
  await userEvent.click(screen.getByRole('button', { name: 'Réglages' }));
  return screen.findByRole('dialog', { name: 'Réglages' });
}

async function confirmSignOut(sheet: HTMLElement) {
  await userEvent.click(within(sheet).getByRole('button', { name: 'Se déconnecter' }));
  await userEvent.click(within(sheet).getByRole('button', { name: 'Oui, me déconnecter' }));
}

test('the theme choice survives a reload', async () => {
  const { unmount } = render(<Shell />);
  let sheet = await openSettings();
  await userEvent.click(within(sheet).getByRole('radio', { name: 'Sombre' }));
  expect(document.documentElement.dataset.theme).toBe('dark');
  unmount();
  expect(loadTheme()).toBe('dark');
  render(<Shell />);
  sheet = await openSettings();
  expect(within(sheet).getByRole('radio', { name: 'Sombre' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
});

test('sign-out is refused while changes wait to be sent', async () => {
  await createTask({ title: 'Pas encore envoyée', date: localDate() });
  render(<Shell />);
  const sheet = await openSettings();
  await confirmSignOut(sheet);
  expect(
    await within(sheet).findByText(/Des modifications attendent d'être envoyées/),
  ).toBeInTheDocument();
  expect(signOut).not.toHaveBeenCalled();
  expect(await db.tasks.count()).toBe(1);
});

test('sign-out clears the local data', async () => {
  await createTask({ title: 'Déjà envoyée', date: localDate() });
  await db.outbox.clear();
  localStorage.setItem('focus.lastUserId', 'user-1');
  render(<Shell />);
  const sheet = await openSettings();
  await confirmSignOut(sheet);
  await vi.waitFor(() => expect(appReload.run).toHaveBeenCalled());
  expect(signOut).toHaveBeenCalled();
  expect(localStorage.getItem('focus.lastUserId')).toBeNull();
  // A sync still running cannot write anything back once the data is wiped.
  await expect(db.meta.put({ key: 'lastPulledAt:tasks', value: 'x' })).rejects.toThrow();
  await db.open();
  expect(await db.tasks.count()).toBe(0);
  expect(await db.meta.count()).toBe(0);
});

test('choosing "Coup de pied" saves the insistence', async () => {
  localStorage.setItem('focus.lastUserId', '00000000-0000-4000-8000-00000000000a');
  render(<Shell />);
  const sheet = await openSettings();
  await userEvent.click(within(sheet).getByRole('radio', { name: 'Coup de pied' }));
  await waitFor(async () => expect((await db.settings.toArray())[0]?.insistence).toBe('kick'));
  const morning = within(sheet).getByLabelText('Matin');
  expect(morning).toHaveValue('08:00');
  expect(within(sheet).getByText(/Fuseau horaire : Europe\/Paris/)).toBeInTheDocument();
});
