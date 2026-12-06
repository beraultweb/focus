import { useLiveQuery } from 'dexie-react-hooks';
import { v5 as uuidv5 } from 'uuid';
import {
  DEFAULT_SETTINGS,
  type ReminderSettings,
} from '../../supabase/functions/_shared/settings.ts';
import { isIphone } from '../push/device';
import { db } from './db';
import type { Settings } from './types';
import { patchRow, saveRow } from './write';

/** Fixed namespace: the same user gets the same settings id on every device. */
const SETTINGS_NAMESPACE = 'b8e4f1a6-2c7d-4e93-8a5b-1d6f0c3e9a72';

export function settingsId(userId: string): string {
  return uuidv5(userId, SETTINGS_NAMESPACE);
}

const KEYS = Object.keys(DEFAULT_SETTINGS) as Array<keyof ReminderSettings>;

function pick(row: Settings | undefined): ReminderSettings {
  if (!row) return { ...DEFAULT_SETTINGS };
  // A row saved before a setting existed lacks it: the default applies.
  return Object.fromEntries(
    KEYS.map((k) => [k, row[k] ?? DEFAULT_SETTINGS[k]]),
  ) as unknown as ReminderSettings;
}

/** The device holds one user's data: their single settings row, if any. */
const stored = () => db.settings.filter((s) => !s.deletedAt).first();

export async function getSettings(): Promise<ReminderSettings> {
  return pick(await stored());
}

/** The user's reminder settings, the defaults until they change one. */
export function useSettings(): ReminderSettings {
  return pick(useLiveQuery(stored));
}

const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Saves a change; the first one creates the row, with this device's time zone. */
export async function updateSettings(patch: Partial<ReminderSettings>): Promise<void> {
  const row = await stored();
  if (row) {
    await patchRow<Settings>('settings', row.id, () => patch);
    return;
  }
  const now = new Date().toISOString();
  const user = localStorage.getItem('focus.lastUserId') ?? 'demo';
  await saveRow('settings', {
    ...DEFAULT_SETTINGS,
    timezone: deviceZone(),
    ...patch,
    id: settingsId(user),
    userId: null,
    createdAt: now,
    updatedAt: null,
    clientUpdatedAt: now,
    deletedAt: null,
  } satisfies Settings);
}

/**
 * Reminders follow the iPhone: when its time zone changes, the settings follow. A computer never
 * writes it. Call it after a pull, so a fresh device does not overwrite the settings with defaults.
 */
export async function syncTimezone(): Promise<void> {
  if (!isIphone()) return;
  const zone = deviceZone();
  if ((await getSettings()).timezone !== zone) await updateSettings({ timezone: zone });
}
