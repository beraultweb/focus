import type { FocusSessionCore } from '../../supabase/functions/_shared/focus.ts';
import type { ReminderSettings } from '../../supabase/functions/_shared/settings.ts';

export type TaskStatus = 'open' | 'done' | 'dropped';

export interface Recurrence {
  freq: 'daily' | 'weekly';
  days?: number[];
  interval?: number;
}

/** The tables the sync engine keeps in step with Supabase (server names). */
export type SyncedTable =
  | 'tasks'
  | 'routines'
  | 'habits'
  | 'habit_logs'
  | 'settings'
  | 'focus_sessions'
  | 'day_reviews'
  | 'projects'
  | 'week_reviews';

/** Columns every synced row has. */
export interface Synced {
  id: string;
  userId: string | null;
  createdAt: string;
  updatedAt: string | null; // set by the server
  clientUpdatedAt: string;
  deletedAt: string | null;
}

/** A task as stored on the device. Mirrors public.tasks in camelCase. */
export interface Task extends Synced {
  title: string;
  note: string | null;
  date: string | null; // 'YYYY-MM-DD', null = inbox
  time: string | null; // 'HH:MM'
  deadlineAt: string | null;
  needsPrep: boolean;
  isPriority: boolean;
  estimateMin: number | null;
  status: TaskStatus;
  doneAt: string | null;
  position: number;
  recurrence: Recurrence | null;
  templateId: string | null;
  /** How many times the task was pushed to a later day or back to the inbox. */
  postponedCount: number;
  /** The project the task belongs to, and its place in the project's list. */
  projectId: string | null;
  projectPosition: number | null;
  /** The Monday of the week the task was picked for, while it has no day. */
  weekOf: string | null;
  /** « Ce soir »: planned for the evening of its day, with no hour yet. */
  evening: boolean;
  /** The first day it was planned for; null while it has no day. How long it has dragged on. */
  plannedOn: string | null;
}

/** A reviewed week (Monday to Sunday). Mirrors public.week_reviews in camelCase. */
export interface WeekReview extends Synced {
  weekOf: string; // the Monday
  validatedAt: string;
}

export type ProjectStatus = 'active' | 'done' | 'archived';

/** A list of tasks written in advance. Mirrors public.projects in camelCase. */
export interface Project extends Synced {
  name: string;
  targetDate: string | null; // 'YYYY-MM-DD'
  position: number;
  status: ProjectStatus;
}

export interface Routine extends Synced {
  name: string;
  reminderTime: string | null; // 'HH:MM'
  position: number;
}

export interface Habit extends Synced {
  name: string;
  icon: string | null;
  days: number[]; // ISO weekdays 1-7; empty = every day
  reminderTime: string | null; // 'HH:MM'
  routineId: string | null;
  position: number;
  archived: boolean;
}

/** A habit done on a day. Unchecking soft-deletes it. */
export interface HabitLog extends Synced {
  habitId: string;
  date: string; // 'YYYY-MM-DD'
}

/** The user's reminder settings: one row per user, id derived from the user id. */
export interface Settings extends Synced, ReminderSettings {}

/** A focus session as stored on the device. Mirrors public.focus_sessions in camelCase. */
export interface FocusSession extends Synced, FocusSessionCore {}

/** What a day looked like when its review was validated. */
export interface ReviewSummary {
  /** Done over planned, rounded; null when nothing was planned. */
  percent: number | null;
  done: number;
  total: number;
  priorities: { done: number; total: number };
  focusMin: number;
  habits: { done: number; total: number };
}

/** A validated evening review. Mirrors public.day_reviews in camelCase. */
export interface DayReview extends Synced {
  date: string; // 'YYYY-MM-DD', the reviewed day
  validatedAt: string;
  plannedAt: string | null;
  summary: ReviewSummary;
}

export interface OutboxEntry {
  seq?: number;
  table: SyncedTable;
  rowId: string;
  queuedAt: string;
}

export interface MetaEntry {
  key: string;
  value: string;
}
