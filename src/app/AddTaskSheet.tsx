import { useState } from 'react';
import { createTask } from '../data/tasks';
import { addDays, fromLocalInput, localDate } from '../lib/dates';
import { formatDayTitle } from '../lib/format';
import { Chip, CoachMessage, QuickAdd } from '../ui/encre';
import { PRIORITY_LIMIT_TEXT, notifyPriorityLimit, usePriorityNotice } from './priorityNotice';
import { DeadlineField } from './DeadlineField';
import { Sheet } from './Sheet';
import { WHEN_CHIPS, planFor, type When } from './when';

/** Where a task went when it does not show behind the sheet (a deadline or a star can move it). */
function addedTo(date: string | null, today: string, inProject: boolean): string | null {
  if (date === null) return inProject ? 'Ajoutée au projet.' : 'Ajoutée dans À trier.';
  if (date <= today) return null;
  if (date === addDays(today, 1)) return 'Ajoutée pour demain.';
  const day = formatDayTitle(date);
  return `Ajoutée pour ${day.charAt(0).toLowerCase()}${day.slice(1)}.`;
}

/** Type, Enter: the task is added and the field is ready for the next one. */
export function AddTaskSheet({
  initial,
  projectId = null,
  onClose,
}: {
  initial: When;
  /** The project whose page is open: a task added there goes in it. */
  projectId?: string | null;
  onClose: () => void;
}) {
  const [when, setWhen] = useState<When>(initial);
  const [deadline, setDeadline] = useState('');
  // Where the last task went, when it is not today: it does not show behind the sheet.
  const [added, setAdded] = useState<string | null>(null);
  const refused = usePriorityNotice();
  return (
    <Sheet label="Nouvelle tâche" onClose={onClose}>
      <QuickAdd
        autoFocus
        onAdd={async ({ title, priority }) => {
          const today = localDate();
          const plan = planFor(when, today);
          const task = await createTask({
            title,
            date: plan.date,
            time: plan.time,
            evening: plan.evening,
            isPriority: priority,
            deadlineAt: fromLocalInput(deadline),
            projectId,
          });
          setDeadline('');
          setAdded(addedTo(task.date, today, projectId !== null));
          if (priority && !task.isPriority) notifyPriorityLimit();
        }}
      />
      <div className="app-chips">
        {WHEN_CHIPS.map((c) => (
          <Chip
            key={c.id}
            icon={c.icon}
            selected={when === c.id}
            onClick={() => {
              setWhen(c.id);
              setAdded(null);
            }}
          >
            {c.label}
          </Chip>
        ))}
      </div>
      {added ? (
        <p className="app-muted" role="status">
          {added}
        </p>
      ) : null}
      <DeadlineField value={deadline} onChange={setDeadline} />
      {refused ? (
        <CoachMessage tone="insist" from="Coach">
          {PRIORITY_LIMIT_TEXT}
        </CoachMessage>
      ) : null}
    </Sheet>
  );
}
