import type { Table } from 'dexie';
import { db } from '../data/db';
import type {
  DayReview,
  FocusSession,
  Habit,
  HabitLog,
  Project,
  WeekReview,
  Recurrence,
  ReviewSummary,
  Routine,
  Settings,
  Synced,
  SyncedTable,
  Task,
  TaskStatus,
} from '../data/types';
import { settingsFromRow } from '../../supabase/functions/_shared/settings.ts';

/** A row as Supabase sends and receives it (snake_case). */
export interface Row {
  id: string;
  user_id: string;
  created_at: string;
  updated_at?: string | null;
  client_updated_at: string;
  deleted_at: string | null;
  [column: string]: unknown;
}

export interface TaskRow extends Row {
  title: string;
  note: string | null;
  date: string | null;
  time: string | null;
  deadline_at: string | null;
  needs_prep: boolean;
  is_priority: boolean;
  estimate_min: number | null;
  status: TaskStatus;
  done_at: string | null;
  position: number;
  recurrence: Recurrence | null;
  template_id: string | null;
  postponed_count: number;
  project_id: string | null;
  project_position: number | null;
  week_of: string | null;
  evening: boolean;
  planned_on: string | null;
}

/** Postgres sends time as 'HH:MM:SS'; the app keeps 'HH:MM'. */
const hhmm = (t: unknown) => (typeof t === 'string' ? t.slice(0, 5) : null);

function common(s: Synced, userId: string) {
  return {
    id: s.id,
    user_id: s.userId ?? userId,
    created_at: s.createdAt,
    client_updated_at: s.clientUpdatedAt,
    deleted_at: s.deletedAt,
  };
}

function fromCommon(r: Row): Synced {
  return {
    id: r.id,
    userId: r.user_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at ?? null,
    clientUpdatedAt: r.client_updated_at,
    deletedAt: r.deleted_at,
  };
}

/** Local task → row to upsert. updated_at is left to the server. */
export function toRow(t: Task, userId: string): TaskRow {
  return {
    ...common(t, userId),
    title: t.title,
    note: t.note,
    date: t.date,
    time: t.time,
    deadline_at: t.deadlineAt,
    needs_prep: t.needsPrep,
    is_priority: t.isPriority,
    estimate_min: t.estimateMin,
    status: t.status,
    done_at: t.doneAt,
    position: t.position,
    recurrence: t.recurrence,
    template_id: t.templateId,
    postponed_count: t.postponedCount,
    project_id: t.projectId,
    project_position: t.projectPosition,
    week_of: t.weekOf,
    evening: t.evening,
    planned_on: t.plannedOn,
  };
}

export function fromRow(r: TaskRow): Task {
  return {
    ...fromCommon(r),
    title: r.title,
    note: r.note,
    date: r.date,
    time: hhmm(r.time),
    deadlineAt: r.deadline_at,
    needsPrep: r.needs_prep,
    isPriority: r.is_priority,
    estimateMin: r.estimate_min,
    status: r.status,
    doneAt: r.done_at,
    position: r.position,
    recurrence: r.recurrence,
    templateId: r.template_id,
    postponedCount: r.postponed_count ?? 0,
    projectId: r.project_id ?? null,
    projectPosition: r.project_position ?? null,
    weekOf: r.week_of ?? null,
    evening: r.evening ?? false,
    plannedOn: r.planned_on ?? null,
  };
}

export interface TableSpec {
  /** The Dexie table holding this server table on the device. */
  local: () => Table<Synced, string>;
  toRow(row: Synced, userId: string): Row;
  fromRow(row: Row): Synced;
}

/** Every synced table: how to find it locally and how to map it to and from the server. */
export const TABLES: Record<SyncedTable, TableSpec> = {
  tasks: {
    local: () => db.tasks as unknown as Table<Synced, string>,
    toRow: (t, u) => toRow(t as Task, u),
    fromRow: (r) => fromRow(r as TaskRow),
  },
  routines: {
    local: () => db.routines as unknown as Table<Synced, string>,
    toRow: (s, u) => {
      const r = s as Routine;
      return { ...common(r, u), name: r.name, reminder_time: r.reminderTime, position: r.position };
    },
    fromRow: (r): Routine => ({
      ...fromCommon(r),
      name: r.name as string,
      reminderTime: hhmm(r.reminder_time),
      position: r.position as number,
    }),
  },
  habits: {
    local: () => db.habits as unknown as Table<Synced, string>,
    toRow: (s, u) => {
      const h = s as Habit;
      return {
        ...common(h, u),
        name: h.name,
        icon: h.icon,
        days: h.days,
        reminder_time: h.reminderTime,
        routine_id: h.routineId,
        position: h.position,
        archived: h.archived,
      };
    },
    fromRow: (r): Habit => ({
      ...fromCommon(r),
      name: r.name as string,
      icon: (r.icon as string | null) ?? null,
      days: (r.days as number[] | null) ?? [],
      reminderTime: hhmm(r.reminder_time),
      routineId: (r.routine_id as string | null) ?? null,
      position: r.position as number,
      archived: Boolean(r.archived),
    }),
  },
  habit_logs: {
    local: () => db.habitLogs as unknown as Table<Synced, string>,
    toRow: (s, u) => {
      const l = s as HabitLog;
      return { ...common(l, u), habit_id: l.habitId, date: l.date };
    },
    fromRow: (r): HabitLog => ({
      ...fromCommon(r),
      habitId: r.habit_id as string,
      date: r.date as string,
    }),
  },
  settings: {
    local: () => db.settings as unknown as Table<Synced, string>,
    toRow: (row, u) => {
      const s = row as Settings;
      return {
        ...common(s, u),
        timezone: s.timezone,
        insistence: s.insistence,
        morning_time: s.morningTime,
        afternoon_time: s.afternoonTime,
        late_afternoon_time: s.lateAfternoonTime,
        prep_time: s.prepTime,
        review_time: s.reviewTime,
        quiet_start: s.quietStart,
        quiet_end: s.quietEnd,
        blocked_sites: s.blockedSites,
        ios_shortcut_name: s.iosShortcutName,
        custom_focus_min: s.customFocusMin,
        custom_break_min: s.customBreakMin,
      };
    },
    fromRow: (r): Settings => ({ ...fromCommon(r), ...settingsFromRow(r) }),
  },
  focus_sessions: {
    local: () => db.focusSessions as unknown as Table<Synced, string>,
    toRow: (row, u) => {
      const f = row as FocusSession;
      return {
        ...common(f, u),
        task_ids: f.taskIds,
        planned_min: f.plannedMin,
        break_min: f.breakMin,
        started_at: f.startedAt,
        ends_at: f.endsAt,
        paused_at: f.pausedAt,
        focus_s: f.focusS,
        status: f.status,
        outcome_note: f.outcomeNote,
      };
    },
    fromRow: (r): FocusSession => ({
      ...fromCommon(r),
      taskIds: (r.task_ids as string[] | null) ?? [],
      plannedMin: r.planned_min as number,
      breakMin: r.break_min as number,
      startedAt: r.started_at as string,
      endsAt: r.ends_at as string,
      pausedAt: (r.paused_at as string | null) ?? null,
      focusS: (r.focus_s as number | null) ?? 0,
      status: r.status as FocusSession['status'],
      outcomeNote: (r.outcome_note as string | null) ?? null,
    }),
  },
  week_reviews: {
    local: () => db.weekReviews as unknown as Table<Synced, string>,
    toRow: (s, u) => {
      const w = s as WeekReview;
      return { ...common(w, u), week_of: w.weekOf, validated_at: w.validatedAt };
    },
    fromRow: (r): WeekReview => ({
      ...fromCommon(r),
      weekOf: r.week_of as string,
      validatedAt: r.validated_at as string,
    }),
  },
  projects: {
    local: () => db.projects as unknown as Table<Synced, string>,
    toRow: (s, u) => {
      const p = s as Project;
      return {
        ...common(p, u),
        name: p.name,
        target_date: p.targetDate,
        position: p.position,
        status: p.status,
      };
    },
    fromRow: (r): Project => ({
      ...fromCommon(r),
      name: r.name as string,
      targetDate: (r.target_date as string | null) ?? null,
      position: r.position as number,
      status: r.status as Project['status'],
    }),
  },
  day_reviews: {
    local: () => db.dayReviews as unknown as Table<Synced, string>,
    toRow: (row, u) => {
      const d = row as DayReview;
      return {
        ...common(d, u),
        date: d.date,
        validated_at: d.validatedAt,
        planned_at: d.plannedAt,
        summary: d.summary,
      };
    },
    fromRow: (r): DayReview => ({
      ...fromCommon(r),
      date: r.date as string,
      validatedAt: r.validated_at as string,
      plannedAt: (r.planned_at as string | null) ?? null,
      summary: r.summary as ReviewSummary,
    }),
  },
};

/** Pull order: parents before children, so a log never arrives before its habit. */
export const TABLE_ORDER: SyncedTable[] = [
  'settings',
  'projects',
  'routines',
  'habits',
  'habit_logs',
  'tasks',
  'focus_sessions',
  'day_reviews',
  'week_reviews',
];
