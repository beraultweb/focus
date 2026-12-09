// Which reminders a user gets on a day, and which are due now. Pure: no network, no clock, no
// storage. The Edge Function sends what dueReminders returns; the app shows nextReminder.
// Rules: docs/superpowers/specs/2026-12-05-phase-3-rappels-design.md §5.3.
import type { FocusSessionCore } from './focus.ts';
import { coachText } from './coach.ts';
import { isoWeekday, occurrenceId, occursOn, type Recurrence } from './recurrence.ts';
import { isQuiet, type ReminderSettings } from './settings.ts';
import { addDays, formatHour, zonedDate, zonedInstant, zonedTime } from './time.ts';

export type CoachSituation =
  // Notifications
  | 'step1'
  | 'step2'
  | 'step2b'
  | 'step3'
  | 'step4'
  | 'after'
  | 'lastCall'
  | 'priority1'
  | 'priority2'
  | 'priority3'
  | 'later'
  | 'eve'
  | 'prep'
  | 'prepLast'
  | 'simple'
  | 'habit'
  | 'routine'
  // Message of the moment on Today
  | 'momentDeadline'
  | 'momentPriorityLate'
  | 'momentStreak'
  | 'momentMorning'
  | 'momentBravo'
  // Focus session: on the timer, then the notifications
  | 'focusStart'
  | 'focusHalf'
  | 'focusLast'
  | 'focusPaused'
  | 'focusBreak'
  | 'focusOutcome'
  | 'focusEnd'
  | 'focusResume'
  | 'focusBreakEnd'
  // Evening review: the notification, then the words on the review screen
  | 'reviewEvening'
  | 'reviewHigh'
  | 'reviewMid'
  | 'reviewLow'
  | 'reviewEmpty'
  | 'reviewPlanned'
  // Projects, under « Prochaines de tes projets » in the review
  | 'projectIdle'
  | 'projectTarget';

export interface RTask {
  id: string;
  title: string;
  date: string | null;
  time: string | null;
  deadlineAt: string | null;
  needsPrep: boolean;
  isPriority: boolean;
  status: 'open' | 'done' | 'dropped';
  recurrence: Recurrence | null;
  templateId: string | null;
  createdAt: string;
  deletedAt: string | null;
}

export interface RHabit {
  id: string;
  name: string;
  days: number[];
  reminderTime: string | null;
  routineId: string | null;
  archived: boolean;
  deletedAt: string | null;
}

export interface RRoutine {
  id: string;
  name: string;
  reminderTime: string | null;
  deletedAt: string | null;
}

export interface RLog {
  habitId: string;
  date: string;
  deletedAt: string | null;
}

export interface ReminderData {
  settings: ReminderSettings;
  tasks: RTask[];
  habits: RHabit[];
  routines: RRoutine[];
  logs: RLog[];
  /** The current focus session, if any, with its first task's title. */
  focus?: { session: FocusSessionCore; taskTitle: string | null } | null;
  /** Days (YYYY-MM-DD) whose evening review is validated: no review notification for them. */
  reviewed?: string[];
}

export interface Reminder {
  key: string; // kind:targetId:day:step, unique per user in reminder_log
  kind: 'task' | 'habit' | 'routine' | 'focus' | 'review';
  targetId: string;
  step: string;
  nth: number; // rank in the target's series that day, to vary the coach's words
  at: Date;
  title: string;
  situation: CoachSituation;
  deadline: string | null; // « avant 14 h », « demain avant 14 h », « jeudi avant 14 h »
  body: string; // the coach's words for this step
}

/** How late a reminder may still be sent (a missed cron minute loses nothing). */
export const CATCH_UP_MS = 10 * 60_000;

const HOUR = 3_600_000;

interface Planned {
  step: string;
  at: Date;
  situation: CoachSituation;
  deadline: string | null;
  /** Comes before the deadline: dropped when it is not earlier than the deadline. */
  before?: Date;
}

const STEP_SITUATION: Record<string, CoachSituation> = {
  s1: 'step1',
  s2: 'step2',
  s2b: 'step2b',
  s3: 'step3',
  s4: 'step4',
};

/** Today's occurrences of the templates, unless a real row with that id already exists. */
function withOccurrences(day: string, data: ReminderData): RTask[] {
  const tz = data.settings.timezone;
  const ids = new Set(data.tasks.map((t) => t.id));
  const virtual: RTask[] = [];
  for (const tpl of data.tasks) {
    if (!tpl.recurrence || tpl.date !== null || tpl.deletedAt) continue;
    if (!occursOn(tpl.recurrence, day, zonedDate(new Date(tpl.createdAt), tz))) continue;
    const id = occurrenceId(tpl.id, day);
    if (ids.has(id)) continue;
    virtual.push({
      ...tpl,
      id,
      date: day,
      isPriority: false,
      deadlineAt: null,
      status: 'open',
      recurrence: null,
      templateId: tpl.id,
    });
  }
  return [...data.tasks, ...virtual];
}

function taskSeries(t: RTask, day: string, s: ReminderSettings): Planned[] {
  const tz = s.timezone;
  const local = (hhmm: string) => zonedInstant(day, hhmm, tz);
  const E = t.deadlineAt ? new Date(t.deadlineAt) : null;
  const eDay = E ? zonedDate(E, tz) : null;
  const eHour = E ? formatHour(zonedTime(E, tz)) : '';
  const gentle = s.insistence === 'gentle';
  const kick = s.insistence === 'kick';

  /** Steps towards a target time; `prefix` 's' (deadline day) or 'p' (preparing the day before). */
  const towards = (target: Date, prefix: 's' | 'p', deadline: string): Planned[] => {
    const afternoon = local(s.afternoonTime);
    const minus = (h: number) => new Date(target.getTime() - h * HOUR);
    const all: Array<[string, Date]> = [
      ['1', local(s.morningTime)],
      ['2', afternoon < minus(3) ? afternoon : minus(3)],
      ...(kick ? ([['2b', minus(2)]] as Array<[string, Date]>) : []),
      ['3', minus(1)],
      ['4', target],
    ];
    const kept = gentle ? all.filter(([n]) => n === '1' || n === '4') : all;
    return kept.map(([n, at]) => ({
      step: `${prefix}${n}`,
      at,
      deadline,
      situation: prefix === 's' ? STEP_SITUATION[`s${n}`] : n === '4' ? 'prepLast' : 'prep',
      before: n === '4' ? undefined : target,
    }));
  };

  // 1. The deadline is today: the full series, then every 2 h until the quiet hours.
  if (E && eDay === day) {
    let series = towards(E, 's', `avant ${eHour}`);
    // The quiet hours would swallow the last steps (« à rendre ce soir »): one last call
    // 15 min before them replaces whatever came in that quarter of an hour.
    const quietStart = local(s.quietStart);
    if (E >= quietStart) {
      const last = new Date(quietStart.getTime() - 15 * 60_000);
      series = series.filter((p) => p.at < last || p.at >= quietStart);
      series.push({
        step: 'sq',
        at: last,
        situation: 'lastCall',
        deadline: `avant ${eHour}`,
        before: E,
      });
      series.sort((a, b) => a.at.getTime() - b.at.getTime());
    }
    if (!gentle) {
      for (let k = 1; k <= 12; k++) {
        const at = new Date(E.getTime() + 2 * k * HOUR);
        if (zonedDate(at, tz) !== day || isQuiet(zonedTime(at, tz), s)) break;
        series.push({ step: `a${k}`, at, situation: 'after', deadline: `avant ${eHour}` });
      }
    }
    return series;
  }
  const tomorrow = eDay === addDays(day, 1);
  // 2. To prepare the day before: the same series, aimed at the preparation time.
  if (E && tomorrow && t.needsPrep) {
    return towards(local(s.prepTime), 'p', `demain avant ${eHour}`);
  }
  // 3. A priority of the day (no deadline, a later one, or one already past).
  if (t.isPriority && t.date === day) {
    const all: Planned[] = [
      { step: 's1', at: local(s.morningTime), situation: 'priority1', deadline: null },
      { step: 's2', at: local(s.afternoonTime), situation: 'priority2', deadline: null },
      { step: 's3', at: local(s.lateAfternoonTime), situation: 'priority3', deadline: null },
    ];
    return gentle ? all.filter((p) => p.step !== 's2') : all;
  }
  // 4. The day before the deadline: one reminder.
  if (E && tomorrow) {
    return [
      {
        step: 'eve',
        at: local(s.lateAfternoonTime),
        situation: 'eve',
        deadline: `demain avant ${eHour}`,
      },
    ];
  }
  // 5. A deadline further away: one gentle reminder on the days the task is planned.
  if (E && eDay! > day && t.date === day) {
    const weekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: tz }).format(E);
    return [
      {
        step: 'm',
        at: local(s.morningTime),
        situation: 'later',
        deadline: `${weekday} avant ${eHour}`,
      },
    ];
  }
  // 6. Any other task of the day with a time: one reminder.
  if (t.date === day && t.time) {
    return [{ step: 't', at: local(t.time), situation: 'simple', deadline: null }];
  }
  return [];
}

/** Keeps the steps that make sense: on the day, rising in time, outside the quiet hours. */
function tidy(series: Planned[], day: string, s: ReminderSettings): Planned[] {
  const kept: Planned[] = [];
  for (const p of series) {
    if (zonedDate(p.at, s.timezone) !== day) continue;
    if (p.before && p.at >= p.before) continue;
    if (kept.length && p.at <= kept[kept.length - 1].at) continue;
    kept.push(p);
  }
  return kept.filter((p) => !isQuiet(zonedTime(p.at, s.timezone), s));
}

/** Every reminder of a local day, sorted by time. */
export function plannedReminders(day: string, data: ReminderData): Reminder[] {
  const s = data.settings;
  const out: Reminder[] = [];
  const add = (kind: Reminder['kind'], targetId: string, title: string, series: Planned[]) => {
    tidy(series, day, s).forEach((p, nth) =>
      out.push({
        key: `${kind}:${targetId}:${day}:${p.step}`,
        kind,
        targetId,
        step: p.step,
        nth,
        at: p.at,
        title,
        situation: p.situation,
        deadline: p.deadline,
        body: coachText(p.situation, `${targetId}:${day}`, nth, { deadline: p.deadline ?? '' }),
      }),
    );
  };

  for (const t of withOccurrences(day, data)) {
    if (t.status !== 'open' || t.deletedAt || t.recurrence) continue;
    add('task', t.id, t.title, taskSeries(t, day, s));
  }

  const done = new Set(
    data.logs.filter((l) => l.date === day && !l.deletedAt).map((l) => l.habitId),
  );
  const weekday = isoWeekday(day);
  const planned = data.habits.filter(
    (h) => !h.deletedAt && !h.archived && (h.days.length === 0 || h.days.includes(weekday)),
  );
  const remindedRoutines = new Map<string, string>(); // routine id → time
  for (const r of data.routines) {
    if (r.deletedAt || !r.reminderTime) continue;
    const pending = planned.some((h) => h.routineId === r.id && !done.has(h.id));
    if (!pending) continue;
    remindedRoutines.set(r.id, r.reminderTime);
    const at = zonedInstant(day, r.reminderTime, s.timezone);
    add('routine', r.id, r.name, [{ step: 'r', at, situation: 'routine', deadline: null }]);
  }
  for (const h of planned) {
    if (!h.reminderTime || done.has(h.id)) continue;
    if (h.routineId && remindedRoutines.get(h.routineId) === h.reminderTime) continue;
    const at = zonedInstant(day, h.reminderTime, s.timezone);
    add('habit', h.id, h.name, [{ step: 'h', at, situation: 'habit', deadline: null }]);
  }

  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** The evening review notification of a day: once, at the review time, unless the day is
 * already reviewed or the review time falls in the quiet hours. */
export function reviewReminder(day: string, data: ReminderData): Reminder | null {
  const s = data.settings;
  if (data.reviewed?.includes(day)) return null;
  const at = zonedInstant(day, s.reviewTime, s.timezone);
  if (zonedDate(at, s.timezone) !== day || isQuiet(zonedTime(at, s.timezone), s)) return null;
  return {
    key: `review::${day}:evening`,
    kind: 'review',
    targetId: '',
    step: 'evening',
    nth: 0,
    at,
    title: 'Bilan du soir',
    situation: 'reviewEvening',
    deadline: null,
    body: coachText('reviewEvening', `review:${day}`, 0),
  };
}

/** Reminders whose time came less than 10 minutes ago and that were not sent yet. */
export function dueReminders(now: Date, data: ReminderData, sentKeys: Set<string>): Reminder[] {
  const today = zonedDate(now, data.settings.timezone);
  const t = now.getTime();
  return [addDays(today, -1), today]
    .flatMap((day) => {
      const review = reviewReminder(day, data);
      return review ? [...plannedReminders(day, data), review] : plannedReminders(day, data);
    })
    .filter((r) => r.at.getTime() <= t && t < r.at.getTime() + CATCH_UP_MS && !sentKeys.has(r.key));
}

/** The next reminder of one task or habit after now, looking up to a week ahead. */
export function nextReminder(targetId: string, now: Date, data: ReminderData): Reminder | null {
  const today = zonedDate(now, data.settings.timezone);
  for (let d = 0; d <= 7; d++) {
    const found = plannedReminders(addDays(today, d), data).find(
      (r) => r.targetId === targetId && r.at > now,
    );
    if (found) return found;
  }
  return null;
}
