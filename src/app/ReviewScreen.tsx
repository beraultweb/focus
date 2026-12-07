import { useState } from 'react';
import { coachText, reviewCoach } from '../../supabase/functions/_shared/coach.ts';
import {
  loadMoved,
  postponeTask,
  saveMoved,
  useDaySummary,
  useReview,
  validateReview,
} from '../data/reviews';
import { dropTask, useUndecided } from '../data/tasks';
import type { ReviewSummary, Task } from '../data/types';
import { addDays, localDate } from '../lib/dates';
import { formatDayTitle, formatDuration } from '../lib/format';
import { pickReviewDay, postponeDate, reviewDay } from '../lib/review';
import { useNow } from '../lib/useToday';
import { Button, CoachMessage, DayProgress, ReviewItem } from '../ui/encre';
import { PlanTomorrow } from './PlanTomorrow';
import { RescheduleSheet } from './RescheduleSheet';
import { Section } from './Section';

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * The « Bilan » tab. It shows yesterday's review first while it is not validated and still has
 * tasks to decide, then the review of the current day (which ends at 4 h).
 */
export function ReviewScreen() {
  const now = useNow();
  const current = reviewDay(now);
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
    />
  );
}

function DayReviewView({
  day,
  late,
  onValidated,
  onShowToday,
}: {
  day: string;
  late: boolean;
  onValidated: () => void;
  /** After a late review: go on to the current day's review. */
  onShowToday: () => void;
}) {
  const review = useReview(day);
  // The day's tasks sent elsewhere in this review: still « not done » in its summary.
  const [moved, setMoved] = useState<Task[]>(() => loadMoved(day));
  const summary = useDaySummary(day, moved);
  const undecided = useUndecided(day);
  const [rescheduling, setRescheduling] = useState<Task | null>(null);
  if (review === undefined || summary === undefined || undecided === undefined) return null;
  const today = localDate();
  const title = `${late ? "Bilan d'hier" : 'Bilan'} · ${lowerFirst(formatDayTitle(day))}`;
  const shownSummary = review?.summary ?? summary;
  const n = undecided.length;
  const next = postponeDate(day, today);
  const todayLink = late ? (
    <Button variant="secondary" block onClick={onShowToday}>
      Faire le bilan du jour
    </Button>
  ) : null;
  if (review && !review.plannedAt) {
    return <PlanTomorrow day={day} tomorrow={next} after={todayLink} />;
  }
  const leaves = (t: Task) => {
    if (t.date !== day || moved.some((m) => m.id === t.id)) return;
    const next = [...moved, { ...t, status: 'open' as const }];
    saveMoved(day, next);
    setMoved(next);
  };
  return (
    <>
      <div className="en-screen-day app-review-head">
        <h1>{title}</h1>
      </div>
      <ReviewTop summary={shownSummary} day={day} planned={Boolean(review)} />
      {review ? (
        <p className="app-review-done">
          {`${next === today ? "Aujourd'hui" : 'Demain'} est prêt.`}
        </p>
      ) : null}
      {review && todayLink ? <div className="app-review-validate">{todayLink}</div> : null}
      {!review ? (
        <>
          {n ? (
            <Section label="À décider" count={n} tone="accent">
              <ul className="en-stack app-list" aria-label="À décider">
                {undecided.map((t) => (
                  <li key={t.id}>
                    <ReviewItem
                      title={t.title}
                      priority={t.isPriority}
                      note={t.date !== day ? formatDayTitle(t.date!) : undefined}
                      onDecide={(d) => {
                        if (d === 'postpone') {
                          leaves(t);
                          void postponeTask(t.id, day, today);
                        } else if (d === 'drop') void dropTask(t.id);
                        else setRescheduling(t);
                      }}
                    />
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          <div className="app-review-validate">
            <Button
              block
              size="lg"
              disabled={n > 0}
              onClick={async () => {
                await validateReview(day, summary);
                onValidated();
              }}
            >
              Valider le bilan
            </Button>
            {n ? <p className="app-muted">{`Encore ${n} à décider`}</p> : null}
          </div>
        </>
      ) : null}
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
