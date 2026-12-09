import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { useDayHabits } from '../data/habits';
import { notifyPriorityLimit } from '../data/priorityEvents';
import { useProjects, useTasksInProjects } from '../data/projects';
import {
  createTask,
  dropTask,
  moveTask,
  setPriority,
  useDayTasks,
  useInboxTasks,
} from '../data/tasks';
import type { Task } from '../data/types';
import { useWeekTasks } from '../data/weeks';
import { localDate } from '../lib/dates';
import { formatDeadline } from '../lib/deadline';
import { formatDayTitle } from '../lib/format';
import { projectCoach } from '../lib/projectCoach';
import { nextTasks } from '../lib/projects';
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

function Star({ task, onStar }: { task: Task; onStar: () => void }) {
  return (
    <IconButton
      label={`Priorité : ${task.title}`}
      icon="star"
      tone="soft"
      className="app-plan-star"
      aria-pressed={task.isPriority ? 'true' : 'false'}
      onClick={() => (task.isPriority ? void setPriority(task.id, false) : onStar())}
    />
  );
}

/** How many next tasks of each project the review offers. */
const PROJECT_NEXT = 2;

/**
 * « Prochaines de tes projets » : the first two undated tasks of each active project, each one
 * tap away from the next day, and the coach's word on the projects (spec §6.4).
 */
function ProjectsNext({
  day,
  next,
  word,
  skip,
}: {
  day: string;
  next: string;
  word: string;
  /** Tasks already offered above (« Cette semaine »): not repeated here. */
  skip: Set<string>;
}) {
  const projects = useProjects();
  const all = useTasksInProjects();
  const tasks = all?.filter((t) => !skip.has(t.id));
  if (!projects || !tasks) return null;
  const offered = projects
    .filter((p) => p.status === 'active')
    .map((p) => ({
      project: p,
      next: nextTasks(
        tasks.filter((t) => t.projectId === p.id),
        PROJECT_NEXT,
      ),
    }))
    .filter((o) => o.next.length);
  const coach = projectCoach(projects, tasks, next, day);
  if (!offered.length && !coach) return null;
  return (
    <Section label="Prochaines de tes projets">
      {offered.map(({ project, next: rows }) => (
        <div key={project.id} className="app-plan-project">
          <h3 className="app-plan-project-name">{project.name}</h3>
          <ul className="en-stack app-list" aria-label={project.name}>
            {rows.map((t) => (
              <li key={t.id} className="app-plan-row">
                <span className="app-plan-title">{t.title}</span>
                <Button
                  variant="secondary"
                  aria-label={`Prévoir ${word.toLowerCase()} : ${t.title}`}
                  onClick={() => void moveTask(t.id, next)}
                >
                  {word}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {coach ? <CoachMessage from="Coach">{coach}</CoachMessage> : null}
    </Section>
  );
}

/**
 * The second half of the review: the day after `day` (`next`, today when yesterday's review is
 * done in the morning). Tasks not finished by `day` are listed with it: they go there on
 * « C'est prêt » unless dropped, moved elsewhere or starred before.
 */
export function PlanNext({
  day,
  next,
  carried,
  onLeave,
  onReschedule,
}: {
  day: string;
  next: string;
  /** Open tasks planned up to `day`, oldest first. */
  carried: Task[];
  /** A task of `day` is about to leave it (it still counts in the day's summary). */
  onLeave: (t: Task) => void;
  onReschedule: (t: Task) => void;
}) {
  const word = next === localDate() ? "Aujourd'hui" : 'Demain';
  const all = useDayTasks(next);
  const inboxAll = useInboxTasks();
  // « Cette semaine » of the planned day: on Sunday evening, the week that starts on Monday.
  const week = useWeekTasks(next);
  const weekIds = new Set((week ?? []).map((t) => t.id));
  const inbox = inboxAll?.filter((t) => !weekIds.has(t.id));
  const deadlines = useDeadlinesOn(next);
  const habits = (useDayHabits(next) ?? []).flatMap((g) => g.habits);
  const refused = usePriorityNotice();
  // While « C'est prêt » moves them, a task can briefly be in both lists: it shows once.
  const carriedIds = new Set(carried.map((t) => t.id));
  const tasks = (all ?? []).filter((t) => t.status !== 'dropped' && !carriedIds.has(t.id));
  const priorities = tasks.filter((t) => t.isPriority);
  const others = tasks.filter((t) => !t.isPriority && t.status === 'open');
  // A task not finished becomes a priority of the next day: it goes there first.
  const starCarried = async (t: Task) => {
    onLeave(t);
    await moveTask(t.id, next, { postponed: true });
    await starTask(t.id);
  };
  return (
    <>
      <div className="en-screen-day app-review-head">
        <h2 className="app-review-next">{`${word} · ${lowerFirst(formatDayTitle(next))}`}</h2>
      </div>
      {refused ? (
        <CoachMessage tone="insist" from="Coach">
          {PRIORITY_LIMIT_TEXT}
        </CoachMessage>
      ) : null}
      <ul className="en-stack app-list" aria-label={word}>
        {priorities.map((t) => (
          <li key={t.id} className="app-plan-row">
            <span className="app-plan-title">{t.title}</span>
            <Star task={t} onStar={() => void starTask(t.id)} />
          </li>
        ))}
        {carried.map((t) => (
          <li key={t.id} className="app-plan-row">
            <button
              type="button"
              className="app-plan-title app-plan-open"
              onClick={() => onReschedule(t)}
            >
              {t.title}
              <span className="app-plan-note">
                {t.date === day
                  ? 'pas finie'
                  : `pas finie · ${lowerFirst(formatDayTitle(t.date!))}`}
              </span>
            </button>
            <Star task={t} onStar={() => void starCarried(t)} />
            <IconButton
              label={`Abandonner : ${t.title}`}
              icon="x"
              tone="soft"
              onClick={() => void dropTask(t.id)}
            />
          </li>
        ))}
        {others.map((t) => (
          <li key={t.id} className="app-plan-row">
            <span className="app-plan-title">{t.title}</span>
            <Star task={t} onStar={() => void starTask(t.id)} />
          </li>
        ))}
      </ul>
      <QuickAdd
        placeholder={`Ajouter pour ${word.toLowerCase()}…`}
        onAdd={async ({ title, priority }) => {
          const t = await createTask({ title, date: next, isPriority: priority });
          if (priority && !t.isPriority) notifyPriorityLimit();
        }}
      />
      {week?.length ? (
        <Section label="Cette semaine" count={week.length}>
          <ul className="en-stack app-list" aria-label="Cette semaine">
            {week.map((t) => (
              <li key={t.id} className="app-plan-row">
                <span className="app-plan-title">{t.title}</span>
                <Button
                  variant="secondary"
                  aria-label={`Prévoir ${word.toLowerCase()} : ${t.title}`}
                  onClick={() => void moveTask(t.id, next)}
                >
                  {word}
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <ProjectsNext day={day} next={next} word={word} skip={weekIds} />
      {inbox?.length ? (
        <Section label="Depuis À trier" count={inbox.length} defaultOpen={false}>
          <ul className="en-stack app-list" aria-label="Depuis À trier">
            {inbox.map((t) => (
              <li key={t.id} className="app-plan-row">
                <span className="app-plan-title">{t.title}</span>
                <Button
                  variant="secondary"
                  aria-label={`Prévoir ${word.toLowerCase()} : ${t.title}`}
                  onClick={() => void moveTask(t.id, next)}
                >
                  {word}
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {deadlines?.length ? (
        <Section label="Échéances" count={deadlines.length} defaultOpen={false}>
          <ul className="en-stack app-list" aria-label="Échéances">
            {deadlines.map((t) => (
              <li key={t.id} className="app-plan-row">
                <span className="app-plan-title">{t.title}</span>
                <span className="app-muted">{formatDeadline(t.deadlineAt!, next)}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {habits.length ? (
        <Section label="Habitudes" count={habits.length} defaultOpen={false}>
          <ul className="en-stack app-list" aria-label="Habitudes">
            {habits.map((h) => (
              <li key={h.habit.id} className="app-plan-row">
                <span className="app-plan-title">{h.habit.name}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );
}
