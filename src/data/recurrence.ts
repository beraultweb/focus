import { localDate } from '../lib/dates';
import { db } from './db';
import type { Task } from './types';
import { saveRow } from './write';
import {
  GENERATED_AT,
  occurrenceId,
  occursOn,
} from '../../supabase/functions/_shared/recurrence.ts';

export {
  FOCUS_NAMESPACE,
  GENERATED_AT,
  isoWeekday,
  occurrenceId,
  occursOn,
} from '../../supabase/functions/_shared/recurrence.ts';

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
      plannedOn: date,
      isPriority: false,
      deadlineAt: null,
      status: 'open',
      doneAt: null,
      recurrence: null,
      weekOf: null,
      templateId: tpl.id,
      postponedCount: 0,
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
