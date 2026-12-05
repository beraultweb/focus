import { useState } from 'react';
import { toggleTask } from '../data/tasks';
import type { Task } from '../data/types';
import { deadlineLevel, formatDeadline } from '../lib/deadline';
import { useNow } from '../lib/useToday';
import { PriorityCard } from '../ui/encre';
import { PickPrioritySheet } from './PickPrioritySheet';
import { Section } from './Section';

const RANKS = [1, 2, 3] as const;

/** The day's three priorities, first on the screen; empty slots invite to pick one. */
export function PrioritiesBlock({
  today,
  priorities,
  onOpen,
}: {
  today: string;
  priorities: Task[];
  onOpen: (t: Task) => void;
}) {
  const [picking, setPicking] = useState(false);
  // Refreshed every minute and on return to the app, so the colour follows the clock.
  const now = useNow();
  return (
    <Section label="Priorités" tone="accent">
      <div className="app-prios">
        {RANKS.map((rank, i) => {
          const t = priorities[i];
          if (!t)
            return <PriorityCard key={rank} rank={rank} empty onPick={() => setPicking(true)} />;
          return (
            <PriorityCard
              key={t.id}
              rank={rank}
              title={t.title}
              done={t.status === 'done'}
              deadline={t.deadlineAt ? formatDeadline(t.deadlineAt, today) : undefined}
              deadlineLevel={t.deadlineAt ? deadlineLevel(t.deadlineAt, now) : undefined}
              onToggle={() => void toggleTask(t.id)}
              onOpen={() => onOpen(t)}
            />
          );
        })}
      </div>
      {picking ? <PickPrioritySheet today={today} onClose={() => setPicking(false)} /> : null}
    </Section>
  );
}
