import type { Task } from '../data/types';

/**
 * The day's percentage (spec §5.5): done over planned, for today's dated tasks that were not
 * dropped plus today's scheduled habits. The inbox and « À venir » never count.
 */
export function dayProgress(
  tasks: Task[],
  habits: Array<{ done: boolean }>,
): { done: number; total: number } {
  const counted = tasks.filter((t) => t.status !== 'dropped' && !t.deletedAt);
  return {
    done: counted.filter((t) => t.status === 'done').length + habits.filter((h) => h.done).length,
    total: counted.length + habits.length,
  };
}

export type TimeOfDay = 'À tout moment' | 'Matin' | 'Après-midi' | 'Soir';

/** No time → À tout moment; before 12 h → Matin; before 18 h → Après-midi; else Soir. */
export function groupByTimeOfDay(tasks: Task[]): Array<{ label: TimeOfDay; tasks: Task[] }> {
  const groups: Record<TimeOfDay, Task[]> = {
    'À tout moment': [],
    Matin: [],
    'Après-midi': [],
    Soir: [],
  };
  for (const t of tasks) {
    const key: TimeOfDay = !t.time
      ? t.evening
        ? 'Soir'
        : 'À tout moment'
      : t.time < '12:00'
        ? 'Matin'
        : t.time < '18:00'
          ? 'Après-midi'
          : 'Soir';
    groups[key].push(t);
  }
  return (Object.keys(groups) as TimeOfDay[])
    .filter((label) => groups[label].length > 0)
    .map((label) => ({
      label,
      tasks: groups[label].sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '')),
    }));
}
