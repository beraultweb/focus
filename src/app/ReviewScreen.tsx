import { useState } from 'react';
import { coachText, reviewCoach } from '../../supabase/functions/_shared/coach.ts';
import { closeDay, loadMoved, saveMoved, useDaySummary, useReview } from '../data/reviews';
import { useDoneOn, useUndecided } from '../data/tasks';
import type { ReviewSummary, Task } from '../data/types';
import { addDays, localDate } from '../lib/dates';
import { formatDayTitle, formatDuration } from '../lib/format';
import { pickReviewDay, postponeDate, reviewDay } from '../lib/review';
import { useNow } from '../lib/useToday';
import { useWeekReview } from '../data/weeks';
import { mondayOf, weekToReview } from '../lib/week';
import { Button, CoachMessage, DayProgress, SegmentedControl } from '../ui/encre';
import { PlanNext } from './PlanTomorrow';
import { RescheduleSheet } from './RescheduleSheet';
import { Section } from './Section';
import { WeekScreen } from './WeekScreen';

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * The « Bilan » tab. It shows yesterday's review first while it is not validated and still has
 * tasks to decide, then the review of the current day (which ends at 4 h).
 */
export function ReviewScreen() {
  const now = useNow();
  const current = reviewDay(now);
  const [mode, setMode] = useState<'day' | 'week'>('day');
  const thisWeek = useWeekReview(mondayOf(current));
  const lastWeek = useWeekReview(addDays(mondayOf(current), -7));
  if (thisWeek === undefined || lastWeek === undefined) return null;
  const due = weekToReview(current, lastWeek !== null, thisWeek !== null);
  return (
    <>
      <SegmentedControl
        label="Bilan"
        className="app-review-mode"
        options={[
          { value: 'day', label: 'Jour' },
          { value: 'week', label: 'Semaine' },
        ]}
        value={mode}
        onChange={(v) => setMode(v as 'day' | 'week')}
      />
      {mode === 'week' ? (
        <WeekScreen due={due} current={current} />
      ) : (
        <DayReviews
          current={current}
          weekButton={
            due === null
              ? null
              : due === mondayOf(current)
                ? 'Préparer la semaine'
                : 'Terminer la semaine dernière'
          }
          onWeek={() => setMode('week')}
        />
      )}
    </>
  );
}

/** The evening review of a day: yesterday's first while it is not done, then today's. */
function DayReviews({
  current,
  weekButton,
  onWeek,
}: {
  current: string;
  weekButton: string | null;
  onWeek: () => void;
}) {
  const yesterday = addDays(current, -1);
  const yesterdayReview = useReview(yesterday);
  const older = useUndecided(yesterday);
  // A review validated during this visit stays on screen until the tab is left.
  const [justValidated, setJustValidated] = useState<string | null>(null);
  // Yesterday's review, once shown, stays until validated: deciding its last task must not
  // switch the screen to today's.
  const [heldYesterday, setHeldYesterday] = useState<string | null>(null);
  if (yesterdayReview === undefined || older === undefined) return null;
  const picked = pickReviewDay(current, yesterdayReview !== null, older.length);
  if (picked === yesterday && heldYesterday !== yesterday) setHeldYesterday(yesterday);
  const shown = justValidated ?? (heldYesterday === yesterday ? yesterday : picked);
  return (
    <DayReviewView
      key={shown}
      day={shown}
      late={shown < current}
      onValidated={() => setJustValidated(shown)}
      onShowToday={() => {
        setJustValidated(null);
        setHeldYesterday(null);
      }}
      weekButton={weekButton}
      onWeek={onWeek}
    />
  );
}

function DayReviewView({
  day,
  late,
  onValidated,
  onShowToday,
  weekButton,
  onWeek,
}: {
  day: string;
  late: boolean;
  onValidated: () => void;
  /** After a late review: go on to the current day's review. */
  onShowToday: () => void;
  /** When the week review is due, the label of the button that opens it. */
  weekButton: string | null;
  onWeek: () => void;
}) {
  const review = useReview(day);
  // The day's tasks sent elsewhere in this review: still « not done » in its summary.
  const [moved, setMoved] = useState<Task[]>(() => loadMoved(day));
  const summary = useDaySummary(day, moved);
  const undecided = useUndecided(day);
  const done = useDoneOn(day);
  const [rescheduling, setRescheduling] = useState<Task | null>(null);
  const [closing, setClosing] = useState(false);
  if (review === undefined || summary === undefined || undecided === undefined) return null;
  const today = localDate();
  const title = `${late ? "Bilan d'hier" : 'Bilan'} · ${lowerFirst(formatDayTitle(day))}`;
  const shownSummary = review?.summary ?? summary;
  const next = postponeDate(day, today);
  const todayLink = late ? (
    <Button variant="secondary" block onClick={onShowToday}>
      Faire le bilan du jour
    </Button>
  ) : null;
  const head = (
    <>
      <div className="en-screen-day app-review-head">
        <h1>{title}</h1>
      </div>
      <ReviewTop summary={shownSummary} day={day} planned={Boolean(review?.plannedAt)} />
    </>
  );
  if (review?.plannedAt) {
    return (
      <>
        {head}
        <p className="app-review-done">
          {`${next === today ? "Aujourd'hui" : 'Demain'} est prêt.`}
        </p>
        {todayLink ? <div className="app-review-validate">{todayLink}</div> : null}
        {weekButton && !late ? (
          <div className="app-review-validate">
            <Button block onClick={onWeek}>
              {weekButton}
            </Button>
          </div>
        ) : null}
      </>
    );
  }
  const leaves = (t: Task) => {
    if (t.date !== day || moved.some((m) => m.id === t.id)) return;
    const list = [...moved, { ...t, status: 'open' as const }];
    saveMoved(day, list);
    setMoved(list);
  };
  const doneLabel = late ? 'Fait hier' : "Fait aujourd'hui";
  return (
    <>
      {head}
      {done?.length ? (
        <Section label={doneLabel} count={done.length} defaultOpen={false}>
          <ul className="en-stack app-list" aria-label={doneLabel}>
            {done.map((t) => (
              <li key={t.id} className="app-plan-row">
                <span className="app-plan-title">{t.title}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <PlanNext
        day={day}
        next={next}
        carried={undecided}
        onLeave={leaves}
        onReschedule={setRescheduling}
      />
      <div className="app-review-validate">
        <Button
          block
          size="lg"
          disabled={closing}
          onClick={async () => {
            setClosing(true);
            try {
              await closeDay(day, summary, next);
              onValidated();
            } finally {
              setClosing(false);
            }
          }}
        >
          C'est prêt
        </Button>
      </div>
      {rescheduling ? (
        <RescheduleSheet
          task={rescheduling}
          day={day}
          today={today}
          onMoved={() => leaves(rescheduling)}
          onClose={() => setRescheduling(null)}
        />
      ) : null}
    </>
  );
}

function ReviewTop({
  summary,
  day,
  planned,
}: {
  summary: ReviewSummary;
  day: string;
  planned: boolean;
}) {
  const { priorities, habits, focusMin } = summary;
  return (
    <>
      {summary.total ? <DayProgress done={summary.done} total={summary.total} /> : null}
      <p className="app-review-stats">
        {`Priorités ${priorities.done}/${priorities.total} · Focus ${formatDuration(focusMin)} · Habitudes ${habits.done}/${habits.total}`}
      </p>
      <CoachMessage from="Coach">
        {planned ? coachText('reviewPlanned', day, 0) : reviewCoach(summary.percent, day)}
      </CoachMessage>
    </>
  );
}
