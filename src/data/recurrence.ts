import { v5 as uuidv5 } from 'uuid';
import { localDate } from '../lib/dates';
import { db } from './db';
import type { Recurrence, Task } from './types';
import { saveRow } from './write';

/** Fixed namespace for occurrence ids: the same template and day give the same id everywhere. */
const FOCUS_NAMESPACE = '6f0c8a52-3b1e-4f5d-9a2c-7e4b1d9c0f31';

/** Generated rows carry the oldest possible edit time, so any real edit wins over them. */
export const GENERATED_AT = '1970-01-01T00:00:00.000Z';

const DAY = 86_400_000;

/** Whole days between two 'YYYY-MM-DD' dates, immune to daylight saving. */
function daysBetween(from: string, to: string): number {
  const utc = (d: string) => {
    const [y, m, dd] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, dd);
  };
  return Math.round((utc(to) - utc(from)) / DAY);
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1;
}

/** Does a repeating task happen on this day? `anchor` is the day the template was created. */
export function occursOn(rec: Recurrence, date: string, anchor: string): boolean {
  const diff = daysBetween(anchor, date);
  if (diff < 0) return false;
  const interval = Math.max(1, rec.interval ?? 1);
  if (rec.freq === 'daily') return diff % interval === 0;
  const days = rec.days?.length ? rec.days : [isoWeekday(anchor)];
  if (!days.includes(isoWeekday(date))) return false;
  // Weeks counted Monday to Monday from the anchor's week.
  const weeks = Math.floor((diff + isoWeekday(anchor) - 1) / 7);
  return weeks % interval === 0;
}

export function occurrenceId(templateId: string, date: string): string {
  return uuidv5(`${templateId}:${date}`, FOCUS_NAMESPACE);
}

const isTemplate = (t: Task) => t.recurrence !== null && t.date === null && !t.deletedAt;

/**
 * Creates the day's occurrence of every repeating task, once. Two devices doing this offline
 * create the same row (same id), and a real edit always wins over a generated copy.
 */
export async function ensureOccurrences(date: string): Promise<number> {
  const templates = await db.tasks.filter(isTemplate).toArray();
  let created = 0;
  for (const tpl of templates) {
    if (!occursOn(tpl.recurrence!, date, localDate(new Date(tpl.createdAt)))) continue;
    const id = occurrenceId(tpl.id, date);
    if (await db.tasks.get(id)) continue;
    const occurrence: Task = {
      ...tpl,
      id,
      date,
      isPriority: false,
      deadlineAt: null,
      status: 'open',
      doneAt: null,
      recurrence: null,
      templateId: tpl.id,
      createdAt: new Date().toISOString(),
      updatedAt: null,
      clientUpdatedAt: GENERATED_AT,
      deletedAt: null,
    };
    await saveRow('tasks', occurrence);
    created++;
  }
  return created;
}
