import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { useProjects, useTasksInProjects } from '../data/projects';
import { dropTask } from '../data/tasks';
import type { Project, Task } from '../data/types';
import { closeWeek, setWeekOf, useWeekDays, useWeekReview, useWeekTasks } from '../data/weeks';
import { addDays, localDate } from '../lib/dates';
import { formatDeadline } from '../lib/deadline';
import { formatDayTitle, formatDuration } from '../lib/format';
import { countsInProject, nextTasks, projectFocusMinutes, projectProgress } from '../lib/projects';
import { useNow } from '../lib/useToday';
import { formatWeekRange, mondayOf, weekSummary } from '../lib/week';
import { Button, IconButton } from '../ui/encre';
import { Section } from './Section';

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
/** How many next tasks of each project the week offers to pick. */
const WEEK_PICK = 5;

/**
 * « Ta semaine » : the week as it stands in the data, and, when its review is due, the next
 * week to prepare on the same screen with one « C'est prêt » (design 2026-12-09-semaine).
 */
export function WeekScreen({ due, current }: { due: string | null; current: string }) {
  const thisMonday = mondayOf(current);
  const [shown, setShown] = useState(due ?? thisMonday);
  // The week closed during this visit, to confirm it while it is shown.
  const [closed, setClosed] = useState<string | null>(null);
  const review = useWeekReview(shown);
  const prepare = shown === due && review === null;
  return (
    <>
      <div className="en-screen-day app-review-head app-week-head">
        <IconButton
          label="Semaine précédente"
          icon="chevron-left"
          tone="soft"
          onClick={() => setShown((m) => addDays(m, -7))}
        />
        <h1>{`Ta semaine · ${formatWeekRange(shown)}`}</h1>
        <IconButton
          label="Semaine suivante"
          icon="chevron-right"
          tone="soft"
          disabled={shown >= thisMonday}
          onClick={() => setShown((m) => addDays(m, 7))}
        />
      </div>
      <WeekSummary monday={shown} current={current} />
      {closed && shown === closed ? <p className="app-review-done">Ta semaine est prête.</p> : null}
      {prepare && closed !== shown ? (
        <PrepareWeek reviewed={shown} current={current} onClosed={() => setClosed(shown)} />
      ) : null}
    </>
  );
}

function WeekSummary({ monday, current }: { monday: string; current: string }) {
  const now = useNow();
  const days = useWeekDays(monday, now);
  const projects = useProjects();
  const tasks = useTasksInProjects();
  const sessions = useLiveQuery(() => db.focusSessions.toArray(), []);
  const postponed = useLiveQuery(
    () =>
      db.tasks
        .filter((t) => t.status === 'open' && !t.deletedAt && (t.postponedCount ?? 0) >= 3)
        .toArray(),
    [],
  );
  if (!days || !projects || !tasks || !sessions || !postponed) return null;
  // Days still to come in the current week do not count yet.
  const sum = weekSummary(days.filter((d) => d.date <= current).map((d) => d.summary));
  const end = addDays(monday, 6);
  const inWeek = (iso: string | null) => {
    if (!iso) return false;
    const d = localDate(new Date(iso));
    return d >= monday && d <= end;
  };
  const weekSessions = sessions.filter((s) => inWeek(s.startedAt));
  const rows = projects
    .map((p) => {
      const own = tasks.filter((t) => t.projectId === p.id);
      const done = own.filter((t) => countsInProject(t) && t.status === 'done' && inWeek(t.doneAt));
      const focus = projectFocusMinutes(p.id, own, weekSessions, now);
      return { p, own, done: done.length, focus };
    })
    .filter((r) => r.p.status === 'active' || r.done || r.focus);
  return (
    <>
      <ul className="app-week-days" aria-label="Jours de la semaine">
        {days.map((d, i) => {
          const future = d.date > current;
          const pct = future ? null : d.summary.percent;
          const state = future ? 'à venir' : pct === null ? 'rien de prévu' : `${pct} %`;
          const label = `${formatDayTitle(d.date)} : ${state}${d.validated ? ', bilan fait' : ''}`;
          return (
            <li key={d.date} aria-label={label} title={label}>
              <span className="app-week-bar">
                <i style={{ height: `${pct ?? 0}%` }} />
              </span>
              <span className="app-week-letter" aria-hidden>
                {LETTERS[i]}
              </span>
              <span className="app-week-mark" aria-hidden>
                {d.validated ? '✓' : '·'}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="app-review-stats">
        {[
          `Priorités ${sum.priorities.done}/${sum.priorities.total}`,
          `Focus ${formatDuration(sum.focusMin)}`,
          sum.habitsPercent === null ? null : `Habitudes ${sum.habitsPercent} %`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {rows.length ? (
        <ul className="app-list app-pick" aria-label="Projets de la semaine">
          {rows.map(({ p, own, done, focus }) => (
            <li key={p.id} className="app-pick-item">
              <span className="app-pick-title">{p.name}</span>
              <span className="app-muted">
                {[
                  `+${done} ${done > 1 ? 'faites' : 'faite'}`,
                  focus ? `${formatDuration(focus)} de focus` : null,
                  `${projectProgress(own).percent ?? 0} %`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {postponed.length ? (
        <Section label="Reportées plusieurs fois" count={postponed.length} defaultOpen={false}>
          <ul className="en-stack app-list" aria-label="Reportées plusieurs fois">
            {postponed.map((t) => (
              <li key={t.id} className="app-plan-row">
                <span className="app-plan-title">{t.title}</span>
                <span className="app-muted">{`(${t.postponedCount} fois)`}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );
}

function PrepareWeek({
  reviewed,
  current,
  onClosed,
}: {
  reviewed: string;
  current: string;
  onClosed: () => void;
}) {
  const prepared = addDays(reviewed, 7);
  const word = prepared > mondayOf(current) ? 'Semaine prochaine' : 'Cette semaine';
  const carried = useWeekTasks(addDays(prepared, -1));
  const projects = useProjects();
  const tasks = useTasksInProjects();
  const deadlines = useLiveQuery(
    () =>
      db.tasks
        .filter((t) => {
          if (t.status !== 'open' || t.deletedAt || !t.deadlineAt) return false;
          const d = localDate(new Date(t.deadlineAt));
          return d >= prepared && d <= addDays(prepared, 6);
        })
        .toArray(),
    [prepared],
  );
  const [closing, setClosing] = useState(false);
  if (!carried || !projects || !tasks || !deadlines) return null;
  const carriedIds = new Set(carried.map((t) => t.id));
  const picks = (p: Project): Task[] =>
    nextTasks(tasks.filter((t) => t.projectId === p.id && !carriedIds.has(t.id))).filter(
      (t, i) => i < WEEK_PICK || t.weekOf === prepared,
    );
  const offered = projects
    .filter((p) => p.status === 'active')
    .map((p) => ({ p, rows: picks(p) }))
    .filter((o) => o.rows.length);
  return (
    <>
      <div className="en-screen-day app-review-head">
        <h2 className="app-review-next">{`${word} · ${formatWeekRange(prepared)}`}</h2>
      </div>
      {carried.length ? (
        <Section label="Pas finies" count={carried.length}>
          <ul className="en-stack app-list" aria-label="Pas finies">
            {carried.map((t) => (
              <li key={t.id} className="app-plan-row">
                <span className="app-plan-title">{t.title}</span>
                <Button
                  variant="ghost"
                  aria-label={`Retirer de la semaine : ${t.title}`}
                  onClick={() => void setWeekOf(t.id, null)}
                >
                  Retirer
                </Button>
                <IconButton
                  label={`Abandonner : ${t.title}`}
                  icon="x"
                  tone="soft"
                  onClick={() => void dropTask(t.id)}
                />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {offered.map(({ p, rows }) => (
        <div key={p.id} className="app-plan-project">
          <h3 className="app-plan-project-name">{p.name}</h3>
          <ul className="en-stack app-list" aria-label={p.name}>
            {rows.map((t) => (
              <li key={t.id} className="app-plan-row">
                <label className="app-check app-plan-title">
                  <input
                    type="checkbox"
                    aria-label={`Cette semaine : ${t.title}`}
                    checked={t.weekOf === prepared}
                    onChange={(e) => void setWeekOf(t.id, e.target.checked ? prepared : null)}
                  />
                  {t.title}
                </label>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {deadlines.length ? (
        <Section label="Échéances" count={deadlines.length} defaultOpen={false}>
          <ul className="en-stack app-list" aria-label="Échéances de la semaine">
            {deadlines.map((t) => (
              <li key={t.id} className="app-plan-row">
                <span className="app-plan-title">{t.title}</span>
                <span className="app-muted">{formatDeadline(t.deadlineAt!, current)}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <div className="app-review-validate">
        <Button
          block
          size="lg"
          disabled={closing}
          onClick={async () => {
            setClosing(true);
            try {
              await closeWeek(reviewed, prepared);
              onClosed();
            } finally {
              setClosing(false);
            }
          }}
        >
          C'est prêt
        </Button>
      </div>
    </>
  );
}
