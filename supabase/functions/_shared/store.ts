// Supabase access for send-reminders, with the service key (the function serves every user).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { FocusSessionCore } from './focus.ts';
import type { FocusStatusStore } from './focusStatus.ts';
import type { RHabit, RLog, RRoutine, RTask } from './reminders.ts';
import type { PushSub, ReminderStore } from './run.ts';
import { isoWeekday, occurrenceId } from './recurrence.ts';
import { DEFAULT_SETTINGS, settingsFromRow } from './settings.ts';
import { addDays, zonedDate, zonedInstant } from './time.ts';

type Row = Record<string, unknown>;

const DAY = 86_400_000;
const TASK_COLUMNS =
  'id, title, date, time, estimate_min, deadline_at, needs_prep, is_priority, status, recurrence, template_id, planned_on, postponed_count, created_at, deleted_at';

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
    estimateMin: (r.estimate_min as number | null) ?? null,
    deadlineAt: (r.deadline_at as string | null) ?? null,
    needsPrep: Boolean(r.needs_prep),
    isPriority: Boolean(r.is_priority),
    status: r.status as RTask['status'],
    recurrence: (r.recurrence as RTask['recurrence']) ?? null,
    templateId: (r.template_id as string | null) ?? null,
    plannedOn: (r.planned_on as string | null) ?? null,
    postponedCount: (r.postponed_count as number | null) ?? 0,
    createdAt: r.created_at as string,
    deletedAt: (r.deleted_at as string | null) ?? null,
  };
}

const FOCUS_COLUMNS =
  'id, task_ids, planned_min, break_min, started_at, ends_at, paused_at, focus_s, status, outcome_note, deleted_at';

/** The user's focus session that matters now: the latest started in the last day, not deleted. */
async function currentFocusSession(
  db: SupabaseClient,
  userId: string,
  now: Date,
): Promise<FocusSessionCore | null> {
  const rows = check(
    await db
      .from('focus_sessions')
      .select(FOCUS_COLUMNS)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .gte('started_at', new Date(now.getTime() - DAY).toISOString()),
  ) as Row[];
  const r = rows.reduce<Row | null>(
    (a, b) => (!a || (b.started_at as string) > (a.started_at as string) ? b : a),
    null,
  );
  if (!r) return null;
  return {
    id: r.id as string,
    taskIds: (r.task_ids as string[] | null) ?? [],
    plannedMin: r.planned_min as number,
    breakMin: r.break_min as number,
    startedAt: r.started_at as string,
    endsAt: r.ends_at as string,
    pausedAt: (r.paused_at as string | null) ?? null,
    focusS: (r.focus_s as number | null) ?? 0,
    status: r.status as FocusSessionCore['status'],
    outcomeNote: (r.outcome_note as string | null) ?? null,
    deletedAt: null,
  };
}

/** A task's title, only from the user's own tasks (the service key sees every user's). */
async function taskTitle(db: SupabaseClient, userId: string, id: string): Promise<string | null> {
  const row = check(
    await db.from('tasks').select('title').eq('id', id).eq('user_id', userId).maybeSingle(),
  ) as Row | null;
  return (row?.title as string | undefined) ?? null;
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

      const none = Promise.resolve({ data: [] as Row[], error: null });
      const [
        around,
        deadlines,
        templates,
        habits,
        routines,
        logs,
        sent,
        subs,
        reviews,
        dragging,
        sleeping,
      ] = await Promise.all([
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
          .select('id, name, days, reminder_time, routine_id, archived, created_at, deleted_at')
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
          .gte('date', addDays(today, -15)),
        db
          .from('reminder_log')
          .select('key')
          .eq('user_id', userId)
          .gte('sent_at', new Date(now.getTime() - 2 * DAY).toISOString()),
        db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId),
        db
          .from('day_reviews')
          .select('date')
          .eq('user_id', userId)
          .is('deleted_at', null)
          .gte('date', yesterday),
        // The coach: open one-off tasks left on earlier days (they may be dragging on)...
        db
          .from('tasks')
          .select(TASK_COLUMNS)
          .eq('user_id', userId)
          .eq('status', 'open')
          .is('deleted_at', null)
          .is('template_id', null)
          .lte('date', addDays(yesterday, -1)),
        // ...and on Mondays, tasks with no day created two weeks ago or more.
        isoWeekday(today) === 1
          ? db
              .from('tasks')
              .select(TASK_COLUMNS)
              .eq('user_id', userId)
              .eq('status', 'open')
              .is('deleted_at', null)
              .is('date', null)
              .is('recurrence', null)
              .is('template_id', null)
              .lte(
                'created_at',
                zonedInstant(addDays(today, -13), '00:00', settings.timezone).toISOString(),
              )
          : none,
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
        ...check(dragging),
        ...check(sleeping),
      ] as Row[]) {
        tasks.set(r.id as string, toTask(r));
      }
      const session = await currentFocusSession(db, userId, now);
      const first = session?.taskIds[0];
      const focus = session
        ? {
            session,
            taskTitle: first
              ? (tasks.get(first)?.title ?? (await taskTitle(db, userId, first)))
              : null,
          }
        : null;
      return {
        data: {
          settings,
          focus,
          reviewed: (check(reviews) as Row[]).map((r) => r.date as string),
          tasks: [...tasks.values()],
          habits: (check(habits) as Row[]).map((r): RHabit => ({
            id: r.id as string,
            name: r.name as string,
            days: (r.days as number[] | null) ?? [],
            reminderTime: hhmm(r.reminder_time),
            routineId: (r.routine_id as string | null) ?? null,
            archived: Boolean(r.archived),
            createdAt: r.created_at as string,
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

    async release(userId, key) {
      check(await db.from('reminder_log').delete().eq('user_id', userId).eq('key', key));
    },

    async deleteSubscription(id) {
      check(await db.from('push_subscriptions').delete().eq('id', id));
    },

    async recordResult(userId, key, result) {
      check(
        await db
          .from('reminder_log')
          .update({ push_result: result })
          .eq('user_id', userId)
          .eq('key', key),
      );
    },
  };
}

/** Supabase access for focus-status, with the service key: the token hash finds the user. */
export function focusStatusStore(db: SupabaseClient): FocusStatusStore {
  return {
    async userForHash(hash) {
      const row = check(
        await db.from('extension_tokens').select('user_id').eq('token_hash', hash).maybeSingle(),
      ) as Row | null;
      return (row?.user_id as string | undefined) ?? null;
    },
    async touch(hash, now) {
      check(
        await db
          .from('extension_tokens')
          .update({ last_seen_at: now.toISOString() })
          .eq('token_hash', hash),
      );
    },
    currentSession: (userId, now) => currentFocusSession(db, userId, now),
    taskTitle: (userId, id) => taskTitle(db, userId, id),
    async blockedSites(userId) {
      const row = check(
        await db
          .from('settings')
          .select('blocked_sites')
          .eq('user_id', userId)
          .is('deleted_at', null)
          .maybeSingle(),
      ) as Row | null;
      return row ? settingsFromRow(row).blockedSites : DEFAULT_SETTINGS.blockedSites;
    },
  };
}
