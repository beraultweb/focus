import Dexie, { type EntityTable } from 'dexie';
import { DEFAULT_SETTINGS } from '../../supabase/functions/_shared/settings.ts';
import type {
  FocusSession,
  Habit,
  HabitLog,
  MetaEntry,
  OutboxEntry,
  Routine,
  Settings,
  Task,
} from './types';

export class FocusDB extends Dexie {
  tasks!: EntityTable<Task, 'id'>;
  routines!: EntityTable<Routine, 'id'>;
  habits!: EntityTable<Habit, 'id'>;
  habitLogs!: EntityTable<HabitLog, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  focusSessions!: EntityTable<FocusSession, 'id'>;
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
  }
}

export const db = new FocusDB();

/** Fired after every local write, so the sync engine can push soon. */
export const localWrites = new EventTarget();
