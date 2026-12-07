import type { ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { useDayHabits } from '../data/habits';
import { notifyPriorityLimit } from '../data/priorityEvents';
import { markPlanned } from '../data/reviews';
import { createTask, moveTask, setPriority, useDayTasks, useInboxTasks } from '../data/tasks';
import type { Task } from '../data/types';
import { localDate } from '../lib/dates';
import { formatDeadline } from '../lib/deadline';
import { formatDayTitle } from '../lib/format';
import { Button, CoachMessage, IconButton, QuickAdd } from '../ui/encre';
import { PRIORITY_LIMIT_TEXT, starTask, usePriorityNotice } from './priorityNotice';
import { Section } from './Section';

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Open tasks whose deadline falls on that local day. */
function useDeadlinesOn(day: string): Task[] | undefined {
  return useLiveQuery(
    () =>
      db.tasks
        .filter(
          (t) =>
            t.status === 'open' &&
            !t.deletedAt &&
            t.deadlineAt !== null &&
            localDate(new Date(t.deadlineAt)) === day,
        )
        .toArray(),
    [day],
  );
}

function PlanRow({ task }: { task: Task }) {
  return (
    <li className="app-plan-row">
      <span className="app-plan-title">{task.title}</span>
      <IconButton
        label={`Priorité : ${task.title}`}
        icon="star"
        tone="soft"
        className="app-plan-star"
        aria-pressed={task.isPriority ? 'true' : 'false'}
        onClick={() => void (task.isPriority ? setPriority(task.id, false) : starTask(task.id))}
      />
    </li>
  );
}

/**
 * « Planifier demain », after the review of `day` is validated: priorities, tasks, the inbox,
 * deadlines and habits of `tomorrow` (today when yesterday's review is done in the morning).
 */
export function PlanTomorrow({
  day,
  tomorrow,
  after,
}: {
  day: string;
  tomorrow: string;
  /** Shown under « C'est prêt » (the way on to today's review after a late one). */
  after?: ReactNode;
}) {
  const isToday = tomorrow === localDate();
  const word = isToday ? "Aujourd'hui" : 'Demain';
  const all = useDayTasks(tomorrow);
  const inbox = useInboxTasks();
  const deadlines = useDeadlinesOn(tomorrow);
  const habits = (useDayHabits(tomorrow) ?? []).flatMap((g) => g.habits);
  const refused = usePriorityNotice();
  const tasks = (all ?? []).filter((t) => t.status !== 'dropped');
  const priorities = tasks.filter((t) => t.isPriority);
  const others = tasks.filter((t) => !t.isPriority && t.status === 'open');
  return (
    <>
      <p className="app-review-done">Bilan validé</p>
      <div className="en-screen-day app-review-head">
        <h1>{`${word} · ${lowerFirst(formatDayTitle(tomorrow))}`}</h1>
      </div>
      {refused ? (
        <CoachMessage tone="insist" from="Coach">
          {PRIORITY_LIMIT_TEXT}
        </CoachMessage>
      ) : null}
      <Section label="Priorités" count={priorities.length}>
        {priorities.length ? (
          <ul className="en-stack app-list" aria-label="Priorités">
            {priorities.map((t) => (
              <PlanRow key={t.id} task={t} />
            ))}
          </ul>
        ) : (
          <p className="app-muted">Touche l'étoile d'une tâche pour en faire une priorité.</p>
        )}
      </Section>
      <Section label="Tâches" count={others.length}>
        <ul className="en-stack app-list" aria-label="Tâches">
          {others.map((t) => (
            <PlanRow key={t.id} task={t} />
          ))}
        </ul>
        <QuickAdd
          placeholder={`Ajouter pour ${word.toLowerCase()}…`}
          onAdd={async ({ title, priority }) => {
            const t = await createTask({ title, date: tomorrow, isPriority: priority });
            if (priority && !t.isPriority) notifyPriorityLimit();
          }}
        />
      </Section>
      {inbox?.length ? (
        <Section label="Depuis À trier" count={inbox.length}>
          <ul className="en-stack app-list" aria-label="Depuis À trier">
            {inbox.map((t) => (
              <li key={t.id} className="app-plan-row">
                <span className="app-plan-title">{t.title}</span>
                <Button
                  variant="secondary"
                  aria-label={`Prévoir ${word.toLowerCase()} : ${t.title}`}
                  onClick={() => void moveTask(t.id, tomorrow)}
                >
                  {word}
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {deadlines?.length ? (
        <Section label="Échéances" count={deadlines.length}>
          <ul className="en-stack app-list" aria-label="Échéances">
            {deadlines.map((t) => (
              <li key={t.id} className="app-plan-row">
                <span className="app-plan-title">{t.title}</span>
                <span className="app-muted">{formatDeadline(t.deadlineAt!, tomorrow)}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {habits.length ? (
        <Section label="Habitudes" count={habits.length}>
          <ul className="en-stack app-list" aria-label="Habitudes">
            {habits.map((h) => (
              <li key={h.habit.id} className="app-plan-row">
                <span className="app-plan-title">{h.habit.name}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <div className="app-review-validate">
        <Button block size="lg" onClick={() => void markPlanned(day)}>
          C'est prêt
        </Button>
        {after}
      </div>
    </>
  );
}
