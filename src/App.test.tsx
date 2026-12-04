import { render, screen } from '@testing-library/react';
import App from './App';
import { useSession } from './auth/useSession';
import { startSync } from './sync/engine';

vi.mock('./auth/useSession', () => ({ useSession: vi.fn() }));
vi.mock('./auth/supabase', () => ({ isConfigured: true, supabase: {} }));
const stopSync = vi.fn();
vi.mock('./sync/engine', () => ({ startSync: vi.fn(() => stopSync) }));
const mockedSession = vi.mocked(useSession);

test('signed-in user lands on today', () => {
  mockedSession.mockReturnValue({ userId: 'u1', loading: false });
  const { unmount } = render(<App />);
  expect(screen.getByRole('button', { name: /aujourd'hui/i })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(startSync).toHaveBeenCalledTimes(1);
  unmount();
  expect(stopSync).toHaveBeenCalled();
});

test('signed-out user sees the sign-in screen', () => {
  mockedSession.mockReturnValue({ userId: null, loading: false });
  render(<App />);
  expect(screen.getByRole('button', { name: 'Recevoir un code' })).toBeInTheDocument();
});
