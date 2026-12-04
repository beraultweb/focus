import { useState } from 'react';
import { createTask } from '../data/tasks';
import { addDays, localDate } from '../lib/dates';
import { Chip, QuickAdd, type IconName } from '../ui/encre';
import { Sheet } from './Sheet';

type When = 'today' | 'tomorrow' | 'someday';

const CHIPS: Array<{ id: When; label: string; icon: IconName }> = [
  { id: 'today', label: "Aujourd'hui", icon: 'sun' },
  { id: 'tomorrow', label: 'Demain', icon: 'calendar' },
  { id: 'someday', label: 'Un jour', icon: 'inbox' },
];

function dateFor(when: When): string | null {
  if (when === 'someday') return null;
  const today = localDate();
  return when === 'today' ? today : addDays(today, 1);
}

/** Type, Enter: the task is added and the field is ready for the next one. */
export function AddTaskSheet({ initial, onClose }: { initial: When; onClose: () => void }) {
  const [when, setWhen] = useState<When>(initial);
  return (
    <Sheet label="Nouvelle tâche" onClose={onClose}>
      {/* Priorities (the star) arrive in phase 2 with the 3-per-day rule. */}
      <QuickAdd
        autoFocus
        allowPriority={false}
        onAdd={({ title }) => void createTask({ title, date: dateFor(when) })}
      />
      <div className="app-chips">
        {CHIPS.map((c) => (
          <Chip key={c.id} icon={c.icon} selected={when === c.id} onClick={() => setWhen(c.id)}>
            {c.label}
          </Chip>
        ))}
      </div>
    </Sheet>
  );
}
