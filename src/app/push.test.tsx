import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { createTask } from '../data/tasks';
import { localDate } from '../lib/dates';
import { fakeDevice } from '../push/fakeDevice';
import { PushCard } from './PushCard';
import { Shell } from './Shell';
import { SettingsSheet } from './SettingsSheet';

// What the next save of the subscription answers (null = saved).
const upsertError = vi.hoisted(() => ({ current: null as { code: string } | null }));

vi.mock('../auth/supabase', () => ({
  isConfigured: true,
  supabase: {
    from: () => ({ upsert: async () => ({ error: upsertError.current }) }),
    functions: { invoke: async () => ({ data: { sent: 1 }, error: null }) },
    auth: { signOut: async () => ({ error: null }) },
  },
}));

const NOT_SET_UP =
  "Les rappels ne sont pas encore branchés sur le serveur : suis l'étape 9 du guide de déploiement.";
const OUTSIDE = "Les rappels arrivent sur l'iPhone, dans l'app installée.";

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  upsertError.current = null;
  history.replaceState(null, '', '/');
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'BElmGWHZvZoMWiDdAjyc4kxzIUhqLQZNmL5DyQwZ8rUQ');
});

test('the notifications button only shows in the installed app on iPhone', async () => {
  for (const env of [
    { iphone: false, standalone: false },
    { iphone: true, standalone: false },
  ]) {
    fakeDevice(env);
    const { unmount } = render(<SettingsSheet onClose={() => {}} />);
    expect(await screen.findByText(OUTSIDE)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Activer les rappels' })).toBeNull();
    unmount();
  }
  fakeDevice({ iphone: true, standalone: true });
  render(<SettingsSheet onClose={() => {}} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Activer les rappels' }));
  expect(await screen.findByText('Activées')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Envoyer une notification de test' }));
  expect(await screen.findByText('Envoyée.')).toBeInTheDocument();
});

test('a refused permission explains how to allow it in iOS settings', async () => {
  fakeDevice({ iphone: true, standalone: true, permission: 'denied' });
  render(<SettingsSheet onClose={() => {}} />);
  expect(
    await screen.findByText('Refusées : autorise Focus dans Réglages iOS > Notifications'),
  ).toBeInTheDocument();
});

test("opening /?task=<id> opens that task's sheet and cleans the address", async () => {
  fakeDevice({ iphone: false, standalone: false });
  const t = await createTask({ title: 'Rendre le dossier', date: localDate() });
  history.replaceState(null, '', `/?task=${t.id}`);
  render(<Shell />);
  const sheet = await screen.findByRole('dialog');
  expect(within(sheet).getByDisplayValue('Rendre le dossier')).toBeInTheDocument();
  expect(location.search).toBe('');
});

test('a notification tapped while the app is open opens the task', async () => {
  const device = fakeDevice({
    iphone: true,
    standalone: true,
    permission: 'granted',
    subscribed: true,
  });
  const t = await createTask({ title: 'Appeler la banque', date: localDate() });
  render(<Shell />);
  await screen.findByText('Appeler la banque');
  await waitFor(() => expect(device.swListeners.length).toBeGreaterThan(0));
  device.swListeners.forEach((f) =>
    f(new MessageEvent('message', { data: { type: 'open', url: `/?task=${t.id}` } })),
  );
  const sheet = await screen.findByRole('dialog');
  expect(within(sheet).getByDisplayValue('Appeler la banque')).toBeInTheDocument();
});

test('"Plus tard" hides the card for good', async () => {
  fakeDevice({ iphone: true, standalone: true });
  const { unmount } = render(<Shell />);
  expect(
    await screen.findByText('Active les rappels pour que je puisse te relancer.'),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Plus tard' }));
  expect(screen.queryByText('Active les rappels pour que je puisse te relancer.')).toBeNull();
  unmount();
  render(<Shell />);
  await screen.findByRole('heading', { level: 1 });
  expect(screen.queryByText('Active les rappels pour que je puisse te relancer.')).toBeNull();
});

test('reminders not set up on the server say so, instead of blaming the connection', async () => {
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', '');
  const device = fakeDevice({ iphone: true, standalone: true });
  render(<PushCard />);
  await userEvent.click(await screen.findByRole('button', { name: 'Activer les rappels' }));
  expect(await screen.findByText(NOT_SET_UP)).toBeInTheDocument();
  expect(device.requestPermission).not.toHaveBeenCalled();
});

test('a subscription the server did not save keeps the card and its error', async () => {
  upsertError.current = { code: 'PGRST205' };
  const device = fakeDevice({ iphone: true, standalone: true });
  render(<PushCard />);
  await userEvent.click(await screen.findByRole('button', { name: 'Activer les rappels' }));
  // The card stays: without the server copy no reminder would ever arrive.
  expect(await screen.findByText(NOT_SET_UP)).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.getByText(NOT_SET_UP)).toBeInTheDocument();
  expect(device.unsubscribe).toHaveBeenCalled();
});
