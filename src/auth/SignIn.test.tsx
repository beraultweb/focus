import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SignIn, type AuthClient } from './SignIn';

function fakeClient(verifyError: Error | null = null) {
  return {
    auth: {
      signInWithOtp: vi.fn().mockResolvedValue({ data: {}, error: null }),
      verifyOtp: vi.fn().mockResolvedValue({ data: {}, error: verifyError }),
    },
  };
}

test('sign in with e-mail code', async () => {
  const client = fakeClient();
  render(<SignIn client={client as unknown as AuthClient} />);
  await userEvent.type(screen.getByLabelText('E-mail'), 'evan@example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Recevoir un code' }));
  expect(client.auth.signInWithOtp).toHaveBeenCalledWith({ email: 'evan@example.com' });

  const code = await screen.findByLabelText('Code reçu par e-mail');
  expect(code).toHaveAttribute('inputmode', 'numeric');
  expect(code).toHaveAttribute('autocomplete', 'one-time-code');
  await userEvent.type(code, '123456');
  expect(client.auth.verifyOtp).toHaveBeenCalledWith({
    email: 'evan@example.com',
    token: '123456',
    type: 'email',
  });
});

test('wrong code shows a retry message', async () => {
  const client = fakeClient(new Error('Token has expired or is invalid'));
  render(<SignIn client={client as unknown as AuthClient} />);
  await userEvent.type(screen.getByLabelText('E-mail'), 'evan@example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Recevoir un code' }));
  await userEvent.type(await screen.findByLabelText('Code reçu par e-mail'), '000000');
  expect(await screen.findByText('Code incorrect ou expiré. Réessaie.')).toBeInTheDocument();
});
