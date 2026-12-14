// The coach's own notifications: a task dragging on (at the morning time), a habit or routine
// missed with no reminder hour of its own (at the afternoon time), and on Mondays a task with no
// day for weeks (half an hour after the morning time). At most 1, 2 or 3 a day by insistence.
import { coachText } from './coach.ts';
import {
  coachCap,
  daysWord,
  missedDays,
  missedHabits,
  sleepyTask,
  staleTasks,
  staleWords,
} from './nudges.ts';
import { isoWeekday } from './recurrence.ts';
import { plannedReminders, type Reminder, type ReminderData } from './reminders.ts';
import { isQuiet } from './settings.ts';
import { zonedDate, zonedInstant, zonedTime } from './time.ts';

const MIN = 60_000;

/**
 * The day's coach notifications, in rank order, cut to the day's cap. Stateless: every step
 * already sent that day uses its slot, and its candidate is not sent again, even for another
 * task (the stale task got done and the next one would take its place).
 */
export function coachReminders(day: string, data: ReminderData, sentKeys: Set<string>): Reminder[] {
  const s = data.settings;
  const tz = s.timezone;
  const morning = zonedInstant(day, s.morningTime, tz);
  const candidates: Reminder[] = [];
  const add = (
    targetId: string,
    step: string,
    at: Date,
    title: string,
    situation: Reminder['situation'],
    days: string,
    link: string,
  ) => {
    if (zonedDate(at, tz) !== day || isQuiet(zonedTime(at, tz), s)) return;
    candidates.push({
      key: `coach:${targetId}:${day}:${step}`,
      kind: 'coach',
      targetId,
      step,
      nth: 0,
      at,
      title,
      situation,
      deadline: null,
      body: coachText(situation, `${targetId}:${day}`, 0, { title, days }),
      link,
    });
  };

  // A task already reminded at that minute (a priority's morning reminder) is not pushed twice:
  // the slot goes to the next stale task.
  const busy = new Set(
    plannedReminders(day, data)
      .filter((r) => r.at.getTime() === morning.getTime())
      .map((r) => r.targetId),
  );
  const stale = staleTasks(data.tasks, day, morning, s.insistence).find(
    (x) => !busy.has(x.task.id),
  );
  if (stale) {
    const words = staleWords(stale.days, stale.level, stale.task.postponedCount);
    add(
      stale.task.id,
      'stale',
      morning,
      stale.task.title,
      words.situation,
      words.days,
      `/?task=${stale.task.id}`,
    );
  }
  const missed = missedHabits(data.habits, data.routines, data.logs, day, tz, s.insistence).find(
    (m) => !m.reminderTime,
  );
  if (missed)
    add(
      missed.id,
      'missed',
      zonedInstant(day, s.afternoonTime, tz),
      missed.name,
      missed.level === 2 ? 'missed2' : 'missed1',
      missedDays(missed),
      missed.kind === 'habit' ? `/?habit=${missed.id}` : '/',
    );
  const sleepy = isoWeekday(day) === 1 ? sleepyTask(data.tasks, day, tz) : null;
  if (sleepy)
    add(
      sleepy.task.id,
      'sleepy',
      new Date(morning.getTime() + 30 * MIN),
      sleepy.task.title,
      'sleepy',
      daysWord(sleepy.days),
      `/?task=${sleepy.task.id}`,
    );

  // A slot is a step of the day (stale, missed, sleepy), whatever it was about: once sent, it is
  // used, even if its task got done and another one would now take its place.
  const used = new Set(
    [...sentKeys]
      .map((k) => k.split(':'))
      .filter(([kind, , d]) => kind === 'coach' && d === day)
      .map(([, , , step]) => step),
  );
  let budget = coachCap(s.insistence) - used.size;
  const picked: Reminder[] = [];
  for (const c of candidates) {
    if (budget <= 0) break;
    if (used.has(c.step)) continue;
    picked.push(c);
    budget--;
  }
  return picked;
}
