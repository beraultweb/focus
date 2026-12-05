// Reminder settings: one row per user in public.settings. Without a row, the defaults apply.

export type Insistence = 'gentle' | 'normal' | 'kick';

export interface ReminderSettings {
  timezone: string; // IANA zone, e.g. 'Europe/Paris'
  insistence: Insistence;
  morningTime: string; // 'HH:MM'
  afternoonTime: string;
  lateAfternoonTime: string;
  prepTime: string; // target the day before, for tasks to prepare
  reviewTime: string;
  quietStart: string;
  quietEnd: string;
}

export const DEFAULT_SETTINGS: ReminderSettings = {
  timezone: 'Europe/Paris',
  insistence: 'normal',
  morningTime: '08:00',
  afternoonTime: '13:30',
  lateAfternoonTime: '17:30',
  prepTime: '18:00',
  reviewTime: '21:00',
  quietStart: '22:00',
  quietEnd: '07:30',
};

const COLUMNS: Record<Exclude<keyof ReminderSettings, 'timezone' | 'insistence'>, string> = {
  morningTime: 'morning_time',
  afternoonTime: 'afternoon_time',
  lateAfternoonTime: 'late_afternoon_time',
  prepTime: 'prep_time',
  reviewTime: 'review_time',
  quietStart: 'quiet_start',
  quietEnd: 'quiet_end',
};

const INSISTENCES: Insistence[] = ['gentle', 'normal', 'kick'];

/** A public.settings row (snake_case, 'HH:MM:SS') → settings, missing values from the defaults. */
export function settingsFromRow(r: Record<string, unknown>): ReminderSettings {
  const s: ReminderSettings = { ...DEFAULT_SETTINGS };
  if (typeof r.timezone === 'string' && r.timezone) s.timezone = r.timezone;
  if (INSISTENCES.includes(r.insistence as Insistence)) s.insistence = r.insistence as Insistence;
  for (const [key, column] of Object.entries(COLUMNS)) {
    const v = r[column];
    if (typeof v === 'string' && v.length >= 5) s[key as keyof typeof COLUMNS] = v.slice(0, 5);
  }
  return s;
}

/** Is this local time inside the quiet hours [quietStart, quietEnd)? The range may cross midnight. */
export function isQuiet(hhmm: string, s: ReminderSettings): boolean {
  const { quietStart: from, quietEnd: to } = s;
  if (from === to) return false;
  return from < to ? hhmm >= from && hhmm < to : hhmm >= from || hhmm < to;
}
