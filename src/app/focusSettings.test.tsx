import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { parseLinkCode, tokenHash } from '../../supabase/functions/_shared/focus.ts';
import { db } from '../data/db';
import { getSettings } from '../data/settings';
import { Shell } from './Shell';

type TokenRow = {
  id: string;
  token_hash: string;
  label: string;
  created_at: string;
  last_seen_at: string | null;
};

const server = vi.hoisted(() => ({ rows: [] as TokenRow[], inserted: [] as unknown[] }));

vi.mock('../auth/supabase', () => ({
  isConfigured: true,
  supabase: {
    auth: { signOut: vi.fn(async () => ({ error: null })) },
    from: () => ({
      select: () => ({
        order: async () => ({ data: [...server.rows], error: null }),
      }),
      insert: async (row: { token_hash: string; label: string }) => {
        server.inserted.push(row);
        server.rows.push({
          id: `id-${server.rows.length + 1}`,
          ...row,
          created_at: new Date().toISOString(),
          last_seen_at: null,
        });
        return { error: null };
      },
      delete: () => ({
        eq: async (_: string, id: string) => {
          server.rows = server.rows.filter((r) => r.id !== id);
          return { error: null };
        },
      }),
    }),
  },
}));

const user = userEvent.setup();

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  server.rows = [];
  server.inserted = [];
  vi.stubEnv('VITE_SUPABASE_URL', 'https://abcd.supabase.co');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function openFocusSettings() {
  await user.click(screen.getByRole('button', { name: 'Réglages' }));
  const sheet = await screen.findByRole('dialog', { name: 'Réglages' });
  return within(sheet).getByRole('group', { name: 'Focus' });
}

test('a site typed as a URL is added once, normalised', async () => {
  render(<Shell />);
  const focus = await openFocusSettings();
  const input = within(focus).getByRole('textbox', { name: 'Site à bloquer' });
  await user.type(input, 'https://www.LinkedIn.com/feed/');
  await user.click(within(focus).getByRole('button', { name: 'Ajouter' }));
  expect(
    await within(focus).findByRole('button', { name: 'Retirer linkedin.com' }),
  ).toBeInTheDocument();
  expect(input).toHaveValue('');
  await user.type(input, 'linkedin.com{Enter}');
  await vi.waitFor(async () =>
    expect((await getSettings()).blockedSites.filter((d) => d === 'linkedin.com')).toHaveLength(1),
  );
  expect((await getSettings()).blockedSites).toHaveLength(10);
});

test('a site can be removed', async () => {
  render(<Shell />);
  const focus = await openFocusSettings();
  await user.click(within(focus).getByRole('button', { name: 'Retirer youtube.com' }));
  await vi.waitFor(async () =>
    expect((await getSettings()).blockedSites).not.toContain('youtube.com'),
  );
  await vi.waitFor(() =>
    expect(within(focus).queryByRole('button', { name: 'Retirer youtube.com' })).toBeNull(),
  );
});

test('junk is refused with a message', async () => {
  render(<Shell />);
  const focus = await openFocusSettings();
  await user.type(within(focus).getByRole('textbox', { name: 'Site à bloquer' }), 'hello{Enter}');
  expect(await within(focus).findByText("Ce n'est pas une adresse de site.")).toBeInTheDocument();
  expect((await getSettings()).blockedSites).toHaveLength(9);
});

test('an empty Shortcut name goes back to Focus', async () => {
  render(<Shell />);
  const focus = await openFocusSettings();
  const name = within(focus).getByRole('textbox', { name: 'Nom du Raccourci' });
  await user.clear(name);
  await user.type(name, 'Travail');
  await user.tab();
  await vi.waitFor(async () => expect((await getSettings()).iosShortcutName).toBe('Travail'));
  await user.clear(name);
  await user.tab();
  await vi.waitFor(async () => expect((await getSettings()).iosShortcutName).toBe('Focus'));
  await vi.waitFor(() => expect(name).toHaveValue('Focus'));
});

test('linking a computer stores only the hash and shows the code once', async () => {
  render(<Shell />);
  let focus = await openFocusSettings();
  await user.click(within(focus).getByRole('button', { name: 'Relier un ordinateur' }));
  const label = within(focus).getByRole('textbox', { name: "Nom de l'ordinateur" });
  expect(label).toHaveValue('Ordinateur');
  await user.clear(label);
  await user.type(label, 'MacBook');
  await user.click(within(focus).getByRole('button', { name: 'Créer le code' }));
  const code = (await within(focus).findByLabelText('Code à coller')).textContent!;
  const parsed = parseLinkCode(code)!;
  expect(parsed.projectUrl).toBe('https://abcd.supabase.co');
  expect(server.inserted).toHaveLength(1);
  const row = server.inserted[0] as Record<string, string>;
  expect(row.label).toBe('MacBook');
  expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);
  expect(Object.values(row)).not.toContain(parsed.token);
  expect(await tokenHash(parsed.token)).toBe(row.token_hash);
  expect(await within(focus).findByText('MacBook')).toBeInTheDocument();

  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  await user.click(within(focus).getByRole('button', { name: 'Copier' }));
  expect(writeText).toHaveBeenCalledWith(code);

  await user.click(screen.getByRole('button', { name: 'Fermer' }));
  focus = await openFocusSettings();
  expect(await within(focus).findByText('MacBook')).toBeInTheDocument();
  expect(within(focus).queryByLabelText('Code à coller')).toBeNull();
});

test('unlinking removes the computer', async () => {
  server.rows = [
    {
      id: 'id-1',
      token_hash: 'h',
      label: 'MacBook',
      created_at: '2026-12-01T10:00:00Z',
      last_seen_at: new Date(Date.now() - 2 * 60_000).toISOString(),
    },
  ];
  render(<Shell />);
  const focus = await openFocusSettings();
  expect(await within(focus).findByText('vu il y a 2 min')).toBeInTheDocument();
  await user.click(within(focus).getByRole('button', { name: 'Délier MacBook' }));
  await vi.waitFor(() => expect(within(focus).queryByText('MacBook')).toBeNull());
  expect(server.rows).toHaveLength(0);
});
