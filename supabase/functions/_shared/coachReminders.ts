// The coach's own notifications: a task dragging on (at the morning time), a habit or routine
// missed with no reminder hour of its own (at the afternoon time), and on Mondays a task with no
// day for weeks (half an hour after the morning time). At most 1, 2 or 3 a day by insistence.
import { coachText } from './coach.ts';
import { coachCap, daysWord, missedDays, missedHabits, sleepyTask, staleTasks } from './nudges.ts';
import { isoWeekday } from './recurrence.ts';
import type { Reminder, ReminderData } from './reminders.ts';
import { isQuiet } from './settings.ts';
import { zonedDate, zonedInstant, zonedTime } from './time.ts';

const MIN = 60_000;

/**
 * The day's coach notifications, in rank order, cut to the day's cap. Stateless: a candidate
 * already sent keeps its slot; a coach notification sent but no longer a candidate (the task got
 * done) still counts against the cap, so nothing new takes its place.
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

  const [stale] = staleTasks(data.tasks, day, morning, s.insistence);
  if (stale)
    add(
      stale.task.id,
      'stale',
      morning,
      stale.task.title,
      stale.level === 2 ? 'stale2' : 'stale1',
      daysWord(stale.days),
      `/?task=${stale.task.id}`,
    );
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

  const mine = new Set(candidates.map((c) => c.key));
  const gone = [...sentKeys].filter(
    (k) => k.startsWith('coach:') && k.split(':')[2] === day && !mine.has(k),
  ).length;
  let budget = coachCap(s.insistence) - gone;
  const picked: Reminder[] = [];
  for (const c of candidates) {
    if (budget <= 0) break;
    picked.push(c);
    budget--;
  }
  return picked;
}
