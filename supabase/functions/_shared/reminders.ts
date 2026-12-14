// Which reminders a user gets on a day, and which are due now. Pure: no network, no clock, no
// storage. The Edge Function sends what dueReminders returns; the app shows nextReminder.
// Rules: docs/superpowers/specs/2026-12-05-phase-3-rappels-design.md §5.3.
import type { FocusSessionCore } from './focus.ts';
import { coachText } from './coach.ts';
import { coachReminders } from './coachReminders.ts';
import { missedDays, missedHabits } from './nudges.ts';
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
  // Timeline blocks: the start of a block asking about the one before, the end of a block
  | 'blockNext'
  | 'blockEnd'
  | 'habit'
  | 'routine'
  // Message of the moment on Today
  | 'momentDeadline'
  | 'momentPriorityLate'
  | 'momentStreak'
  | 'momentMorning'
  | 'momentBravo'
  // Phase 6.2: a task dragging on, one with no day for weeks, a habit missed, the day's state
  | 'stale1'
  | 'stale2'
  | 'pushed'
  | 'sleepy'
  | 'missed1'
  | 'missed2'
  | 'noPriority'
  | 'nothingDone'
  | 'comeback'
  | 'milestone'
  | 'suggest'
  // Focus session: on the timer, then the notifications
  | 'focusStart'
  | 'focusHalf'
  | 'focusLast'
  | 'focusPaused'
  | 'focusBreak'
  | 'focusOutcome'
  | 'focusEnd'
  | 'focusEndNoBreak'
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
  /** The block's length on the timeline; 30 min when unknown. */
  estimateMin: number | null;
  deadlineAt: string | null;
  needsPrep: boolean;
  isPriority: boolean;
  status: 'open' | 'done' | 'dropped';
  recurrence: Recurrence | null;
  templateId: string | null;
  /** The first day it was planned for (see tasks.planned_on). */
  plannedOn: string | null;
  /** How many times it was pushed back. */
  postponedCount: number;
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
  createdAt: string;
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
  kind: 'task' | 'habit' | 'routine' | 'focus' | 'review' | 'coach';
  targetId: string;
  step: string;
  nth: number; // rank in the target's series that day, to vary the coach's words
  at: Date;
  title: string;
  situation: CoachSituation;
  deadline: string | null; // « avant 14 h », « demain avant 14 h », « jeudi avant 14 h »
  body: string; // the coach's words for this step
  /** The task the notification asks about: tapping it opens « Où en est cette tâche ? ». */
  checkId?: string;
  /** Where tapping it leads, when not the target's own sheet (the coach's notifications). */
  link?: string;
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
  /** A block's words: the block before (start) or the end hour (end). */
  prev?: string;
  end?: string;
  checkId?: string;
}

const MIN = 60_000;
/** A block without a duration lasts this long on the timeline. */
const DEFAULT_BLOCK_MIN = 30;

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
        if (zonedDate(at, tz) !== day) break;
        // An early deadline is followed up once the quiet hours end (tidy drops the quiet ones).
        if (isQuiet(zonedTime(at, tz), s)) continue;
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
  // 3. A priority of the day (no deadline, a later one, or one already past). Due tomorrow, its
  // last reminder is the one of the day before (« demain avant 14 h »).
  if (t.isPriority && t.date === day) {
    const all: Planned[] = [
      { step: 's1', at: local(s.morningTime), situation: 'priority1', deadline: null },
      { step: 's2', at: local(s.afternoonTime), situation: 'priority2', deadline: null },
      E && tomorrow
        ? {
            step: 'eve',
            at: local(s.lateAfternoonTime),
            situation: 'eve',
            deadline: `demain avant ${eHour}`,
          }
        : { step: 's3', at: local(s.lateAfternoonTime), situation: 'priority3', deadline: null },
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
  // 6. Any other task: its hour on the timeline is handled by blockSteps.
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

interface Block {
  t: RTask;
  start: Date;
  end: Date;
}

/**
 * The timeline's steps of a task placed at an hour: one at the start of its block, asking about
 * the block before when that one is still open, and one at its end, asking whether it is done,
 * unless another block starts within 15 min. The hour is in the step, so a block moved later is
 * announced again at its new hour.
 */
function blockSteps(b: Block, blocks: Block[], tz: string): Planned[] {
  const startMs = b.start.getTime();
  const sameStart = blocks
    .filter((o) => o.t.status === 'open' && o.start.getTime() === startMs)
    .sort((x, y) => x.t.createdAt.localeCompare(y.t.createdAt) || x.t.id.localeCompare(y.t.id));
  const prev =
    sameStart[0]?.t.id === b.t.id
      ? blocks
          .filter((o) => {
            const e = o.end.getTime();
            return (
              o.t.id !== b.t.id && o.t.status === 'open' && e > startMs - 60 * MIN && e <= startMs
            );
          })
          .sort((x, y) => y.end.getTime() - x.end.getTime())[0]
      : undefined;
  const steps: Planned[] = [
    {
      step: `b@${zonedTime(b.start, tz)}`,
      at: b.start,
      situation: prev ? 'blockNext' : 'simple',
      deadline: null,
      ...(prev ? { prev: prev.t.title, checkId: prev.t.id } : {}),
    },
  ];
  const endMs = b.end.getTime();
  const followed = blocks.some(
    (o) => o.t.id !== b.t.id && o.start.getTime() >= endMs && o.start.getTime() <= endMs + 15 * MIN,
  );
  if (!followed) {
    const endHour = zonedTime(b.end, tz);
    steps.push({
      step: `e@${endHour}`,
      at: b.end,
      situation: 'blockEnd',
      deadline: null,
      end: formatHour(endHour),
      checkId: b.t.id,
    });
  }
  return steps;
}

/** Every reminder of a local day, sorted by time. */
export function plannedReminders(day: string, data: ReminderData): Reminder[] {
  const s = data.settings;
  const out: Reminder[] = [];
  const add = (
    kind: Reminder['kind'],
    targetId: string,
    title: string,
    series: Planned[],
    days?: string,
  ) => {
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
        body: coachText(p.situation, `${targetId}:${day}`, nth, {
          deadline: p.deadline ?? '',
          title,
          prev: p.prev,
          end: p.end,
          days,
        }),
        ...(p.checkId ? { checkId: p.checkId } : {}),
      }),
    );
  };

  const tasks = withOccurrences(day, data);
  // The day's timeline: tasks placed at an hour, done ones too (they still fill their slot).
  const blocks: Block[] = tasks
    .filter(
      (t) => t.date === day && t.time && !t.recurrence && !t.deletedAt && t.status !== 'dropped',
    )
    .map((t) => {
      const start = zonedInstant(day, t.time!, s.timezone);
      const end = new Date(start.getTime() + (t.estimateMin ?? DEFAULT_BLOCK_MIN) * MIN);
      const midnight = zonedInstant(addDays(day, 1), '00:00', s.timezone);
      return { t, start, end: end > midnight ? midnight : end };
    });
  for (const t of tasks) {
    if (t.status !== 'open' || t.deletedAt || t.recurrence) continue;
    let series = taskSeries(t, day, s);
    const block = blocks.find((b) => b.t.id === t.id);
    if (block) {
      // The start of the block replaces whatever this task had in the quarter hour before.
      const from = block.start.getTime() - 15 * MIN;
      series = series.filter((p) => p.at.getTime() < from || p.at > block.start);
      series = [...series, ...blockSteps(block, blocks, s.timezone)].sort(
        (x, y) => x.at.getTime() - y.at.getTime(),
      );
    }
    add('task', t.id, t.title, series);
  }

  const done = new Set(
    data.logs.filter((l) => l.date === day && !l.deletedAt).map((l) => l.habitId),
  );
  const weekday = isoWeekday(day);
  const planned = data.habits.filter(
    (h) => !h.deletedAt && !h.archived && (h.days.length === 0 || h.days.includes(weekday)),
  );
  // A habit or routine missed day after day: its own reminder says so.
  const missed = new Map(
    missedHabits(data.habits, data.routines, data.logs, day, s.timezone, s.insistence).map((m) => [
      `${m.kind}:${m.id}`,
      m,
    ]),
  );
  const situationOf = (kind: 'habit' | 'routine', id: string) => {
    const m = missed.get(`${kind}:${id}`);
    return m
      ? {
          situation: (m.level === 2 ? 'missed2' : 'missed1') as CoachSituation,
          days: missedDays(m),
        }
      : { situation: kind as CoachSituation, days: undefined };
  };
  const remindedRoutines = new Map<string, string>(); // routine id → time
  for (const r of data.routines) {
    if (r.deletedAt || !r.reminderTime) continue;
    const pending = planned.some((h) => h.routineId === r.id && !done.has(h.id));
    if (!pending) continue;
    remindedRoutines.set(r.id, r.reminderTime);
    const at = zonedInstant(day, r.reminderTime, s.timezone);
    const { situation, days } = situationOf('routine', r.id);
    add('routine', r.id, r.name, [{ step: 'r', at, situation, deadline: null }], days);
  }
  for (const h of planned) {
    if (!h.reminderTime || done.has(h.id)) continue;
    if (h.routineId && remindedRoutines.get(h.routineId) === h.reminderTime) continue;
    const at = zonedInstant(day, h.reminderTime, s.timezone);
    const { situation, days } = situationOf('habit', h.id);
    add('habit', h.id, h.name, [{ step: 'h', at, situation, deadline: null }], days);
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
      return [
        ...plannedReminders(day, data),
        ...(review ? [review] : []),
        ...coachReminders(day, data, sentKeys),
      ];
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
