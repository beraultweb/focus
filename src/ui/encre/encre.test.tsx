import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DayProgress, DeadlineTag, PriorityCard, QuickAdd, TabBar, TaskCard } from '.';

test('empty PriorityCard invites to pick a priority', async () => {
  const onPick = vi.fn();
  render(<PriorityCard rank={3} empty onPick={onPick} />);
  await userEvent.click(screen.getByRole('button', { name: /choisir une priorité/i }));
  expect(onPick).toHaveBeenCalledTimes(1);
});

test('TaskCard check calls onToggle once per click', async () => {
  const onToggle = vi.fn();
  render(<TaskCard title="Appeler le garage" onToggle={onToggle} />);
  await userEvent.click(screen.getByRole('checkbox', { name: 'Fait : Appeler le garage' }));
  expect(onToggle).toHaveBeenCalledTimes(1);
});

test('DeadlineTag says the level in words', () => {
  const { rerender, container } = render(<DeadlineTag level="late">avant 14 h</DeadlineTag>);
  expect(container.textContent).toMatch(/^En retard/);
  rerender(<DeadlineTag level="now">avant 14 h</DeadlineTag>);
  expect(container.textContent).toMatch(/^Maintenant/);
});

test('DayProgress shows a French percentage', () => {
  render(<DayProgress done={5} total={12} />);
  expect(screen.getByText('42 %')).toBeInTheDocument();
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '42');
});

test('QuickAdd submits on Enter and clears', async () => {
  const onAdd = vi.fn();
  render(<QuickAdd onAdd={onAdd} />);
  const input = screen.getByRole('textbox', { name: 'Nouvelle tâche' });
  await userEvent.type(input, 'Appeler{Enter}');
  expect(onAdd).toHaveBeenCalledWith({ title: 'Appeler', priority: false });
  expect(input).toHaveValue('');
});

test('TabBar marks the active tab', () => {
  render(
    <TabBar
      active="inbox"
      items={[
        { id: 'today', label: "Aujourd'hui", icon: 'calendar' },
        { id: 'inbox', label: 'Boîte', icon: 'inbox' },
      ]}
    />,
  );
  expect(screen.getByRole('button', { name: /boîte/i })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('button', { name: /aujourd'hui/i })).not.toHaveAttribute('aria-current');
});
