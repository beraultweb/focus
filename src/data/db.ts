import Dexie, { type EntityTable } from 'dexie';
import { DEFAULT_SETTINGS } from '../../supabase/functions/_shared/settings.ts';
import { localDate } from '../lib/dates';
import type {
  DayReview,
  FocusSession,
  Habit,
  HabitLog,
  MetaEntry,
  Project,
  WeekReview,
  OutboxEntry,
  Routine,
  Settings,
  Task,
} from './types';

export /** The day the planned_on column arrived: the same in the server migration. */
const PLANNED_ON_CUTOFF = '2026-12-10';

class FocusDB extends Dexie {
  tasks!: EntityTable<Task, 'id'>;
  routines!: EntityTable<Routine, 'id'>;
  habits!: EntityTable<Habit, 'id'>;
  habitLogs!: EntityTable<HabitLog, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  focusSessions!: EntityTable<FocusSession, 'id'>;
  dayReviews!: EntityTable<DayReview, 'id'>;
  projects!: EntityTable<Project, 'id'>;
  weekReviews!: EntityTable<WeekReview, 'id'>;
  outbox!: EntityTable<OutboxEntry, 'seq'>;
  meta!: EntityTable<MetaEntry, 'key'>;

  constructor() {
    super('focus');
    this.version(1).stores({
      tasks: 'id, date, status, updatedAt, deletedAt',
      outbox: '++seq, rowId',
      meta: 'key',
    });
    this.version(2)
      .stores({
        routines: 'id, position',
        habits: 'id, routineId, position',
        habitLogs: 'id, habitId, date, [habitId+date]',
      })
      .upgrade(async (tx) => {
        // The pull cursor became one per table.
        const old = await tx.table<MetaEntry, string>('meta').get('lastPulledAt');
        if (old) await tx.table('meta').put({ key: 'lastPulledAt:tasks', value: old.value });
      });
    this.version(3).stores({ settings: 'id' });
    this.version(4)
      .stores({ focusSessions: 'id, startedAt, status' })
      .upgrade(async (tx) => {
        // A settings row saved before the focus settings existed gets their defaults.
        const { blockedSites, iosShortcutName, customFocusMin, customBreakMin } = DEFAULT_SETTINGS;
        const defaults = { blockedSites, iosShortcutName, customFocusMin, customBreakMin };
        await tx
          .table<Record<string, unknown>, string>('settings')
          .toCollection()
          .modify((row) => {
            for (const [k, v] of Object.entries(defaults)) {
              if (row[k] === undefined) row[k] = Array.isArray(v) ? [...v] : v;
            }
          });
      });
    this.version(5)
      .stores({ dayReviews: 'id, date' })
      .upgrade(async (tx) => {
        // Tasks stored before the evening review have never been postponed.
        await tx
          .table<Record<string, unknown>, string>('tasks')
          .toCollection()
          .modify((row) => {
            if (row.postponedCount === undefined) row.postponedCount = 0;
          });
      });
    this.version(6)
      .stores({
        projects: 'id, position',
        tasks: 'id, date, status, updatedAt, deletedAt, projectId',
      })
      .upgrade(async (tx) => {
        // Tasks stored before projects belong to none.
        await tx
          .table<Record<string, unknown>, string>('tasks')
          .toCollection()
          .modify((row) => {
            if (row.projectId === undefined) row.projectId = null;
            if (row.projectPosition === undefined) row.projectPosition = null;
          });
      });
    this.version(7)
      .stores({ weekReviews: 'id, weekOf' })
      .upgrade(async (tx) => {
        // Tasks stored before the week review were picked for no week.
        await tx
          .table<Record<string, unknown>, string>('tasks')
          .toCollection()
          .modify((row) => {
            if (row.weekOf === undefined) row.weekOf = null;
          });
      });
    this.version(8).upgrade(async (tx) => {
      // « Ce soir » was the hour 19:00: open tasks from today on at 19:00 become evening
      // tasks with no hour (the server migration does the same).
      const today = localDate();
      await tx
        .table<Record<string, unknown>, string>('tasks')
        .toCollection()
        .modify((row) => {
          const tonight =
            row.status === 'open' &&
            !row.deletedAt &&
            row.time === '19:00' &&
            typeof row.date === 'string' &&
            row.date >= today;
          row.evening = tonight;
          if (tonight) row.time = null;
        });
    });
    this.version(9).upgrade(async (tx) => {
      // The first day a task was planned for (the server migration does the same, with the same
      // fixed cutoff, whatever day each runs): its date from the cutoff on, else the older of its
      // date and its creation day.
      const today = PLANNED_ON_CUTOFF;
      await tx
        .table<Record<string, unknown>, string>('tasks')
        .toCollection()
        .modify((row) => {
          const date = typeof row.date === 'string' ? row.date : null;
          if (date === null) {
            row.plannedOn = null;
            return;
          }
          const created =
            typeof row.createdAt === 'string' ? localDate(new Date(row.createdAt)) : date;
          row.plannedOn = date >= today ? date : created < date ? created : date;
        });
    });
  }
}

export const db = new FocusDB();

/** Fired after every local write, so the sync engine can push soon. */
export const localWrites = new EventTarget();
