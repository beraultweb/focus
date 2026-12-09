import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { Shell } from './Shell';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

async function addTask(title: string, chip?: string) {
  await userEvent.click(screen.getByRole('button', { name: 'Ajouter une tâche' }));
  const input = screen.getByRole('textbox', { name: 'Nouvelle tâche' });
  expect(input).toHaveFocus();
  if (chip) await userEvent.click(screen.getByRole('button', { name: chip }));
  await userEvent.type(input, `${title}{Enter}`);
}

test('add a task in two taps', async () => {
  render(<Shell />);
  await addTask('Appeler la banque');
  const list = await screen.findByRole('list', { name: 'À tout moment' });
  expect(await within(list).findByText('Appeler la banque')).toBeInTheDocument();
});

test('"Un jour" sends the task to the inbox', async () => {
  render(<Shell />);
  await addTask('Ranger la cave', 'Un jour');
  await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
  expect(screen.queryByText('Ranger la cave')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Projets' }));
  await userEvent.click(await screen.findByRole('button', { name: /^À trier/ }));
  expect(await screen.findByText('Ranger la cave')).toBeInTheDocument();
});

test('check a task with one tap', async () => {
  render(<Shell />);
  await addTask('Répondre aux mails');
  await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
  const box = await screen.findByRole('checkbox', { name: 'Fait : Répondre aux mails' });
  await userEvent.click(box);
  expect(
    await screen.findByRole('checkbox', { name: 'Décocher : Répondre aux mails' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Répondre aux mails')).toBeInTheDocument();
});

test('delete from the task sheet', async () => {
  render(<Shell />);
  await addTask('Tâche à supprimer');
  await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Tâche à supprimer' }));
  await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
  await vi.waitFor(() => expect(screen.queryByText('Tâche à supprimer')).not.toBeInTheDocument());
});

test('empty day invites to add a task', async () => {
  render(<Shell />);
  expect(await screen.findByText('Rien de prévu. Ajoute ta première tâche.')).toBeInTheDocument();
});

test('sync badge tells offline and pending changes', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  render(<Shell />);
  expect(await screen.findByText('Hors ligne')).toBeInTheDocument();
  online.mockReturnValue(true);
  await act(async () => {
    window.dispatchEvent(new Event('online'));
    await db.outbox.bulkAdd([
      { table: 'tasks', rowId: 'a', queuedAt: '' },
      { table: 'tasks', rowId: 'b', queuedAt: '' },
    ]);
  });
  expect(await screen.findByText('2 modifications en attente')).toBeInTheDocument();
  online.mockRestore();
});

test('sync badge tells when the server refused a change', async () => {
  render(<Shell />);
  await act(async () => {
    await db.meta.put({ key: 'rejectedCount', value: '1' });
  });
  expect(await screen.findByText('1 modification refusée par le serveur')).toBeInTheDocument();
});
