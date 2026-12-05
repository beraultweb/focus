// Supabase access for send-reminders, with the service key (the function serves every user).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { RHabit, RLog, RRoutine, RTask } from './reminders.ts';
import type { PushSub, ReminderStore } from './run.ts';
import { occurrenceId } from './recurrence.ts';
import { DEFAULT_SETTINGS, settingsFromRow } from './settings.ts';
import { addDays, zonedDate } from './time.ts';

type Row = Record<string, unknown>;

const DAY = 86_400_000;
const TASK_COLUMNS =
  'id, title, date, time, deadline_at, needs_prep, is_priority, status, recurrence, template_id, created_at, deleted_at';

function check<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

const hhmm = (t: unknown) => (typeof t === 'string' ? t.slice(0, 5) : null);

function toTask(r: Row): RTask {
  return {
    id: r.id as string,
    title: r.title as string,
    date: (r.date as string | null) ?? null,
    time: hhmm(r.time),
    deadlineAt: (r.deadline_at as string | null) ?? null,
    needsPrep: Boolean(r.needs_prep),
    isPriority: Boolean(r.is_priority),
    status: r.status as RTask['status'],
    recurrence: (r.recurrence as RTask['recurrence']) ?? null,
    templateId: (r.template_id as string | null) ?? null,
    createdAt: r.created_at as string,
    deletedAt: (r.deleted_at as string | null) ?? null,
  };
}

export function supabaseStore(db: SupabaseClient): ReminderStore {
  return {
    async usersWithSubscriptions() {
      const rows = check(await db.from('push_subscriptions').select('user_id'));
      return [...new Set((rows as Row[]).map((r) => r.user_id as string))];
    },

    async loadUser(userId, now) {
      const settingsRow = check(
        await db
          .from('settings')
          .select('*')
          .eq('user_id', userId)
          .is('deleted_at', null)
          .maybeSingle(),
      ) as Row | null;
      const settings = settingsRow ? settingsFromRow(settingsRow) : DEFAULT_SETTINGS;
      const today = zonedDate(now, settings.timezone);
      const yesterday = addDays(today, -1);

      const [around, deadlines, templates, habits, routines, logs, sent, subs] = await Promise.all([
        // Every row of these days, done or deleted too: a real occurrence hides its template.
        db
          .from('tasks')
          .select(TASK_COLUMNS)
          .eq('user_id', userId)
          .gte('date', yesterday)
          .lte('date', addDays(today, 1)),
        db
          .from('tasks')
          .select(TASK_COLUMNS)
          .eq('user_id', userId)
          .eq('status', 'open')
          .is('deleted_at', null)
          .gte('deadline_at', new Date(now.getTime() - DAY).toISOString())
          .lte('deadline_at', new Date(now.getTime() + 3 * DAY).toISOString()),
        db
          .from('tasks')
          .select(TASK_COLUMNS)
          .eq('user_id', userId)
          .not('recurrence', 'is', null)
          .is('date', null)
          .is('deleted_at', null),
        db
          .from('habits')
          .select('id, name, days, reminder_time, routine_id, archived, deleted_at')
          .eq('user_id', userId)
          .is('deleted_at', null),
        db
          .from('routines')
          .select('id, name, reminder_time, deleted_at')
          .eq('user_id', userId)
          .is('deleted_at', null),
        db
          .from('habit_logs')
          .select('habit_id, date, deleted_at')
          .eq('user_id', userId)
          .gte('date', yesterday),
        db
          .from('reminder_log')
          .select('key')
          .eq('user_id', userId)
          .gte('sent_at', new Date(now.getTime() - 2 * DAY).toISOString()),
        db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId),
      ]);

      // An occurrence moved to another day or to the inbox keeps its id: load it wherever it is,
      // or the template would bring back a reminder for today.
      const ids = (check(templates) as Row[]).flatMap((t) =>
        [yesterday, today, addDays(today, 1)].map((d) => occurrenceId(t.id as string, d)),
      );
      const occurrences = ids.length
        ? check(await db.from('tasks').select(TASK_COLUMNS).eq('user_id', userId).in('id', ids))
        : [];

      const tasks = new Map<string, RTask>();
      for (const r of [
        ...check(around),
        ...check(deadlines),
        ...check(templates),
        ...occurrences,
      ] as Row[]) {
        tasks.set(r.id as string, toTask(r));
      }
      return {
        data: {
          settings,
          tasks: [...tasks.values()],
          habits: (check(habits) as Row[]).map((r): RHabit => ({
            id: r.id as string,
            name: r.name as string,
            days: (r.days as number[] | null) ?? [],
            reminderTime: hhmm(r.reminder_time),
            routineId: (r.routine_id as string | null) ?? null,
            archived: Boolean(r.archived),
            deletedAt: null,
          })),
          routines: (check(routines) as Row[]).map((r): RRoutine => ({
            id: r.id as string,
            name: r.name as string,
            reminderTime: hhmm(r.reminder_time),
            deletedAt: null,
          })),
          logs: (check(logs) as Row[]).map((r): RLog => ({
            habitId: r.habit_id as string,
            date: r.date as string,
            deletedAt: (r.deleted_at as string | null) ?? null,
          })),
        },
        sentKeys: new Set((check(sent) as Row[]).map((r) => r.key as string)),
        subs: check(subs) as PushSub[],
      };
    },

    async claim(userId, r) {
      const { error } = await db.from('reminder_log').insert({
        user_id: userId,
        key: r.key,
        step: r.step,
        task_id: r.kind === 'task' ? r.targetId : null,
        habit_id: r.kind === 'habit' ? r.targetId : null,
        routine_id: r.kind === 'routine' ? r.targetId : null,
      });
      if (!error) return true;
      if (error.code === '23505') return false;
      throw new Error(error.message);
    },

    async deleteSubscription(id) {
      check(await db.from('push_subscriptions').delete().eq('id', id));
    },
  };
}
