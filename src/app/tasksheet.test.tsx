import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../data/db';
import { createTask, updateTask } from '../data/tasks';
import { localDate } from '../lib/dates';
import { Shell } from './Shell';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const today = () => localDate();
const byTitle = (title: string) => db.tasks.filter((t) => t.title === title).first();

async function openAdd() {
  await userEvent.click(screen.getByRole('button', { name: 'Ajouter une tâche' }));
  return screen.findByRole('dialog', { name: 'Nouvelle tâche' });
}

test('"Ce soir" plans the task for tonight, with no hour', async () => {
  render(<Shell />);
  const sheet = await openAdd();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Ce soir' }));
  await userEvent.type(
    within(sheet).getByRole('textbox', { name: 'Nouvelle tâche' }),
    'Lire{Enter}',
  );
  await vi.waitFor(async () => expect(await byTitle('Lire')).toBeTruthy());
  const t = await byTitle('Lire');
  expect(t).toMatchObject({ date: today(), time: null, evening: true });
  const list = await screen.findByRole('list', { name: 'Soir' });
  expect(within(list).getByText('Lire')).toBeInTheDocument();
});

test('a deadline can be given when the task is created', async () => {
  render(<Shell />);
  const sheet = await openAdd();
  const field = within(sheet).getByLabelText('Échéance');
  fireEvent.change(field, { target: { value: `${today()}T18:00` } });
  await userEvent.type(
    within(sheet).getByRole('textbox', { name: 'Nouvelle tâche' }),
    'Rapport{Enter}',
  );
  await vi.waitFor(async () => expect(await byTitle('Rapport')).toBeTruthy());
  expect((await byTitle('Rapport'))?.deadlineAt).toBe(new Date(`${today()}T18:00`).toISOString());
  // The next task starts without it (cleared once the save is done).
  await vi.waitFor(() => expect(field).toHaveValue(''));
});

test('the star in quick add makes a priority, a fourth is refused', async () => {
  render(<Shell />);
  let sheet = await openAdd();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Prioritaire' }));
  await userEvent.type(
    within(sheet).getByRole('textbox', { name: 'Nouvelle tâche' }),
    'Dossier{Enter}',
  );
  await vi.waitFor(async () => expect((await byTitle('Dossier'))?.isPriority).toBe(true));
  await userEvent.click(within(sheet).getByRole('button', { name: 'Fermer' }));
  await createTask({ title: 'Banque', date: today(), isPriority: true });
  await createTask({ title: 'Sport', date: today(), isPriority: true });
  sheet = await openAdd();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Prioritaire' }));
  await userEvent.type(
    within(sheet).getByRole('textbox', { name: 'Nouvelle tâche' }),
    'Ménage{Enter}',
  );
  expect(await within(sheet).findByText(/Trois priorités, c'est le maximum/)).toBeInTheDocument();
  const m = await byTitle('Ménage');
  expect(m).toMatchObject({ date: today(), isPriority: false });
});

test('setting a deadline shows the tag on the card', async () => {
  await createTask({ title: 'Rendre le rapport', date: today() });
  render(<Shell />);
  await userEvent.click(await screen.findByRole('button', { name: 'Rendre le rapport' }));
  const sheet = await screen.findByRole('dialog', { name: 'Rendre le rapport' });
  const prep = within(sheet).getByRole('checkbox', { name: 'À préparer la veille' });
  expect(prep).toBeDisabled();
  const field = within(sheet).getByLabelText('Échéance');
  fireEvent.change(field, { target: { value: `${today()}T14:00` } });
  fireEvent.blur(field);
  await vi.waitFor(() => expect(prep).toBeEnabled());
  await userEvent.click(within(sheet).getByRole('button', { name: 'Fermer' }));
  const list = await screen.findByRole('list', { name: 'À tout moment' });
  expect(await within(list).findByText(/avant 14 h/)).toBeInTheDocument();
});

test('choosing "Certains jours" turns the task into a recurring template', async () => {
  const sport = await createTask({ title: 'Sport', date: today() });
  render(<Shell />);
  await userEvent.click(await screen.findByRole('button', { name: 'Sport' }));
  const sheet = await screen.findByRole('dialog', { name: 'Sport' });
  await userEvent.click(within(sheet).getByRole('button', { name: 'Certains jours' }));
  const wanted = ['Lundi', 'Mercredi', 'Vendredi'];
  for (const day of ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']) {
    const chip = await within(sheet).findByRole('button', { name: day });
    const on = chip.getAttribute('aria-pressed') === 'true';
    if (on !== wanted.includes(day)) await userEvent.click(chip);
  }
  await vi.waitFor(async () =>
    // By id: today's occurrence, made from the template, has the same title.
    expect(await db.tasks.get(sport.id)).toMatchObject({
      date: null,
      recurrence: { freq: 'weekly', days: [1, 3, 5] },
    }),
  );
  await userEvent.click(within(sheet).getByRole('button', { name: 'Fermer' }));
  await userEvent.click(screen.getByRole('button', { name: 'Projets' }));
  await userEvent.click(await screen.findByRole('button', { name: /^À trier/ }));
  const list = await screen.findByRole('list', { name: 'Tâches récurrentes' });
  expect(within(list).getByText('Sport')).toBeInTheDocument();
  expect(within(list).getByText('Lun., mer., ven.')).toBeInTheDocument();
});

test('Escape closes the sheet and focus returns to the task', async () => {
  await createTask({ title: 'Lire', date: today() });
  render(<Shell />);
  const opener = await screen.findByRole('button', { name: 'Lire' });
  await userEvent.click(opener);
  const sheet = await screen.findByRole('dialog', { name: 'Lire' });
  expect(sheet.contains(document.activeElement)).toBe(true);
  for (let i = 0; i < 30; i++) {
    await userEvent.tab();
    expect(sheet.contains(document.activeElement)).toBe(true);
  }
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Lire' })).toHaveFocus();
});

test('an open sheet holds the page behind it still', async () => {
  render(<Shell />);
  const sheet = await openAdd();
  expect(document.documentElement.style.overflow).toBe('hidden');
  // iOS ignores overflow: hidden in the installed app; pinning the body is what holds it.
  expect(document.body.style.position).toBe('fixed');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Fermer' }));
  await vi.waitFor(() => expect(document.documentElement.style.overflow).toBe(''));
  expect(document.body.style.position).toBe('');
});

test('with the keyboard open, the sheet fits the part of the screen above it', async () => {
  const listeners: Record<string, () => void> = {};
  const vv = {
    height: 812,
    offsetTop: 0,
    addEventListener: (type: string, f: () => void) => (listeners[type] = f),
    removeEventListener: vi.fn(),
  };
  Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
  render(<Shell />);
  const sheet = await openAdd();
  const root = document.documentElement.style;
  expect(root.getPropertyValue('--vv-height')).toBe('812px');
  vv.height = 480;
  vv.offsetTop = 120;
  listeners.resize();
  expect(root.getPropertyValue('--vv-height')).toBe('480px');
  expect(root.getPropertyValue('--vv-top')).toBe('120px');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Fermer' }));
  await vi.waitFor(() => expect(root.getPropertyValue('--vv-height')).toBe(''));
  Object.defineProperty(window, 'visualViewport', { value: undefined, configurable: true });
});

test('the deadline is saved when the field is left, and can be removed', async () => {
  const t = await createTask({ title: 'Impôts', date: today() });
  render(<Shell />);
  await userEvent.click(await screen.findByRole('button', { name: 'Impôts' }));
  const sheet = await screen.findByRole('dialog', { name: 'Impôts' });
  const field = within(sheet).getByLabelText('Échéance');
  // Turning the iOS wheel goes through many values: none is saved until the field is left.
  fireEvent.change(field, { target: { value: `${today()}T09:00` } });
  await new Promise((r) => setTimeout(r, 50));
  expect((await db.tasks.get(t.id))?.deadlineAt).toBeNull();
  fireEvent.change(field, { target: { value: `${today()}T16:00` } });
  fireEvent.blur(field);
  await vi.waitFor(async () =>
    expect((await db.tasks.get(t.id))?.deadlineAt).toBe(new Date(`${today()}T16:00`).toISOString()),
  );
  await userEvent.click(within(sheet).getByRole('button', { name: "Retirer l'échéance" }));
  await vi.waitFor(async () => expect((await db.tasks.get(t.id))?.deadlineAt).toBeNull());
  expect(field).toHaveValue('');
});

test('the deadline of a new task can be removed before adding it', async () => {
  render(<Shell />);
  const sheet = await openAdd();
  const field = within(sheet).getByLabelText('Échéance');
  fireEvent.change(field, { target: { value: `${today()}T18:00` } });
  await userEvent.click(within(sheet).getByRole('button', { name: "Retirer l'échéance" }));
  expect(field).toHaveValue('');
  expect(within(sheet).queryByRole('button', { name: "Retirer l'échéance" })).toBeNull();
});

test('a duration set by dragging shows as its own chip, selected', async () => {
  const t = await createTask({ title: 'Long', date: today() });
  await updateTask(t.id, { estimateMin: 75 });
  render(<Shell />);
  await userEvent.click(await screen.findByRole('button', { name: /^Long/ }));
  const sheet = await screen.findByRole('dialog');
  expect(within(sheet).getByRole('button', { name: '1 h 15', pressed: true })).toBeInTheDocument();
  expect(within(sheet).getByRole('button', { name: '45 min' })).toBeInTheDocument();
  expect(within(sheet).getByRole('button', { name: '2 h' })).toBeInTheDocument();
});
