import { render, screen } from '@testing-library/react';
import App from './App';
import { useSession } from './auth/useSession';

vi.mock('./auth/useSession', () => ({ useSession: vi.fn() }));
vi.mock('./auth/supabase', () => ({ isConfigured: true, supabase: {} }));
const mockedSession = vi.mocked(useSession);

test('signed-in user lands on today', () => {
  mockedSession.mockReturnValue({ session: { user: { id: 'u1' } } as never, loading: false });
  render(<App />);
  expect(screen.getByRole('heading', { name: /aujourd'hui/i })).toBeInTheDocument();
});

test('signed-out user sees the sign-in screen', () => {
  mockedSession.mockReturnValue({ session: null, loading: false });
  render(<App />);
  expect(screen.getByRole('button', { name: 'Recevoir un code' })).toBeInTheDocument();
});
