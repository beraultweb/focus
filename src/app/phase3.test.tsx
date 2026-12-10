import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { zonedInstant } from '../../supabase/functions/_shared/time.ts';
import { db } from '../data/db';
import { notifyPriorityLimit } from '../data/priorityEvents';
import { createTask, updateTask } from '../data/tasks';
import { fakeDevice } from '../push/fakeDevice';
import { InstallGate } from './InstallGuide';
import { PRIORITY_LIMIT_TEXT } from './priorityNotice';
import { TaskSheet } from './TaskSheet';
import { TodayScreen } from './TodayScreen';

const D = '2026-12-07';
const at = (hhmm: string) => zonedInstant(D, hhmm, 'Europe/Paris');

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

const App = () => <p>Focus</p>;

test('Safari on iPhone shows the install guide until "Continuer dans Safari"', async () => {
  fakeDevice({ iphone: true, standalone: false });
  const { unmount } = render(
    <InstallGate>
      <App />
    </InstallGate>,
  );
  expect(
    screen.getByRole('heading', { name: 'Installe Focus sur ton iPhone' }),
  ).toBeInTheDocument();
  expect(screen.queryByText('Focus')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Continuer dans Safari' }));
  expect(screen.getByText('Focus')).toBeInTheDocument();
  unmount();
  render(
    <InstallGate>
      <App />
    </InstallGate>,
  );
  expect(screen.getByText('Focus')).toBeInTheDocument();
});

test('the guide never shows on a computer or in the installed app', () => {
  for (const env of [
    { iphone: false, standalone: false },
    { iphone: true, standalone: true },
  ]) {
    fakeDevice(env);
    const { unmount } = render(
      <InstallGate>
        <App />
      </InstallGate>,
    );
    expect(screen.getByText('Focus')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Installe Focus sur ton iPhone' })).toBeNull();
    unmount();
  }
});

test('the task sheet shows the next reminder', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at('14:00'));
  const t = await createTask({ title: 'Dossier', date: D, isPriority: true });
  await updateTask(t.id, { deadlineAt: at('18:00').toISOString() });
  const task = (await db.tasks.get(t.id))!;
  render(<TaskSheet task={task} onClose={() => {}} />);
  expect(await screen.findByText("Prochain rappel : aujourd'hui 17 h")).toBeInTheDocument();

  const plain = await createTask({ title: 'Sans heure', date: D });
  render(<TaskSheet task={plain} onClose={() => {}} />);
  expect(await screen.findByText('Pas de rappel prévu')).toBeInTheDocument();
});

test('Today shows one coach message, the refused priority first', async () => {
  fakeDevice({ iphone: false, standalone: false });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at('09:00'));
  await createTask({ title: 'Dossier', date: D, isPriority: true });
  const { container } = render(
    <TodayScreen
      onOpen={() => {}}
      onOpenHabit={() => {}}
      onFocus={() => {}}
      onReview={() => {}}
      onAddAt={() => {}}
      onCheck={() => {}}
    />,
  );
  await screen.findByText('Dossier');
  await vi.waitFor(() => expect(container.querySelectorAll('.en-coach')).toHaveLength(1));
  expect(container.querySelector('.en-coach')).not.toHaveTextContent(PRIORITY_LIMIT_TEXT);
  act(() => notifyPriorityLimit());
  await vi.waitFor(() =>
    expect(container.querySelector('.en-coach')).toHaveTextContent(PRIORITY_LIMIT_TEXT),
  );
  expect(container.querySelectorAll('.en-coach')).toHaveLength(1);
});
