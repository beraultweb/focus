import type { DeadlineLevel } from '../ui/encre';
import { addDays, localDate } from './dates';
import { formatHour } from './format';

const HOUR = 3_600_000;

/**
 * How urgent a deadline is, aligned with the reminder steps: 'soon' from 3 h before
 * (step 2), 'now' from 1 h before (step 3), 'late' once passed.
 */
export function deadlineLevel(deadlineAt: string, now: Date): DeadlineLevel {
  const left = Date.parse(deadlineAt) - now.getTime();
  if (left <= 0) return 'late';
  if (left <= HOUR) return 'now';
  if (left <= 3 * HOUR) return 'soon';
  return 'calm';
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 'avant 14 h' today, 'demain avant 9 h 30', 'jeu. avant 14 h' within the week, '12 déc.' later.
 * Always in the device's local time.
 */
export function formatDeadline(deadlineAt: string, today: string): string {
  const d = new Date(deadlineAt);
  const day = localDate(d);
  const hour = `avant ${formatHour(`${pad(d.getHours())}:${pad(d.getMinutes())}`)}`;
  if (day === today) return hour;
  if (day === addDays(today, 1)) return `demain ${hour}`;
  if (day > today && day <= addDays(today, 6)) {
    return `${d.toLocaleDateString('fr-FR', { weekday: 'short' })} ${hour}`;
  }
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}
