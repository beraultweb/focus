import { useState } from 'react';
import { createTask } from '../data/tasks';
import { localDate } from '../lib/dates';
import { Chip, CoachMessage, QuickAdd } from '../ui/encre';
import { PRIORITY_LIMIT_TEXT, notifyPriorityLimit, usePriorityNotice } from './priorityNotice';
import { Sheet } from './Sheet';
import { WHEN_CHIPS, planFor, type When } from './when';

/** Type, Enter: the task is added and the field is ready for the next one. */
export function AddTaskSheet({ initial, onClose }: { initial: When; onClose: () => void }) {
  const [when, setWhen] = useState<When>(initial);
  const refused = usePriorityNotice();
  return (
    <Sheet label="Nouvelle tâche" onClose={onClose}>
      <QuickAdd
        autoFocus
        onAdd={async ({ title, priority }) => {
          const plan = planFor(when, localDate());
          // A star on a task without a day plans it for today (the star is a today thing).
          const date = priority && plan.date === null ? localDate() : plan.date;
          const task = await createTask({ title, date, time: plan.time, isPriority: priority });
          if (priority && !task.isPriority) notifyPriorityLimit();
        }}
      />
      <div className="app-chips">
        {WHEN_CHIPS.map((c) => (
          <Chip key={c.id} icon={c.icon} selected={when === c.id} onClick={() => setWhen(c.id)}>
            {c.label}
          </Chip>
        ))}
      </div>
      {refused ? (
        <CoachMessage tone="insist" from="Coach">
          {PRIORITY_LIMIT_TEXT}
        </CoachMessage>
      ) : null}
    </Sheet>
  );
}
