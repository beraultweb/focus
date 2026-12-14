// The notifications of a focus session: end of the focus time, automatic resume after a pause
// that ran out, end of the break. Sent by the same cron as the reminders; quiet hours do not
// apply (the user asked for this session).
import { coachText } from './coach.ts';
import { PAUSE_MAX_MS } from './focus.ts';
import { formatMinutes } from './time.ts';
import { CATCH_UP_MS, type CoachSituation, type Reminder, type ReminderData } from './reminders.ts';

const MINUTE = 60_000;

export function dueFocusReminders(
  now: Date,
  focus: ReminderData['focus'],
  sentKeys: Set<string>,
): Reminder[] {
  if (!focus) return [];
  const { session: s, taskTitle } = focus;
  if (s.deletedAt || s.status === 'stopped') return [];
  const open = s.status === 'running' || s.status === 'paused';
  let end = Date.parse(s.endsAt);
  const events: Array<{ step: string; at: number; situation: CoachSituation }> = [];
  if (s.status === 'paused' && s.pausedAt) {
    // The pause runs out on its own: the session resumes and ends 5 minutes later.
    events.push({
      step: 'resume',
      at: Date.parse(s.pausedAt) + PAUSE_MAX_MS,
      situation: 'focusResume',
    });
    end += PAUSE_MAX_MS;
  }
  if (open) {
    events.push({
      step: 'end',
      at: end,
      situation: s.breakMin > 0 ? 'focusEnd' : 'focusEndNoBreak',
    });
  }
  if (s.breakMin > 0) {
    events.push({ step: 'breakEnd', at: end + s.breakMin * MINUTE, situation: 'focusBreakEnd' });
  }

  // The focus time left when the pause began: what is left when it resumes.
  const left =
    s.pausedAt !== null
      ? formatMinutes(
          Math.max(1, Math.round((Date.parse(s.endsAt) - Date.parse(s.pausedAt)) / MINUTE)),
        )
      : '';
  const t = now.getTime();
  return events
    .filter((e) => e.at <= t && t < e.at + CATCH_UP_MS)
    .map((e): Reminder => ({
      key: `focus:${s.id}:${e.step}:${new Date(e.at).toISOString()}`,
      kind: 'focus',
      targetId: s.id,
      step: e.step,
      nth: 0,
      at: new Date(e.at),
      title: 'Focus',
      situation: e.situation,
      deadline: null,
      body: coachText(e.situation, `${s.id}:${e.step}`, 0, {
        title: taskTitle ?? 'ta session',
        left,
      }),
    }))
    .filter((r) => !sentKeys.has(r.key));
}
