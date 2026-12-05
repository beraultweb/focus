import { addDays } from '../lib/dates';
import type { IconName } from '../ui/encre';

export type When = 'today' | 'tonight' | 'tomorrow' | 'someday';

export const TONIGHT = '19:00';

export const WHEN_CHIPS: Array<{ id: When; label: string; icon: IconName }> = [
  { id: 'today', label: "Aujourd'hui", icon: 'sun' },
  { id: 'tonight', label: 'Ce soir', icon: 'moon' },
  { id: 'tomorrow', label: 'Demain', icon: 'calendar' },
  { id: 'someday', label: 'Un jour', icon: 'inbox' },
];

/** The day and, for « Ce soir », the hour a chip stands for. */
export function planFor(when: When, today: string): { date: string | null; time?: string } {
  if (when === 'someday') return { date: null };
  if (when === 'tomorrow') return { date: addDays(today, 1) };
  return when === 'tonight' ? { date: today, time: TONIGHT } : { date: today };
}

/** Which chip a planned task matches, if any. */
export function whenOf(date: string | null, time: string | null, today: string): When | null {
  if (date === null) return 'someday';
  if (date === today) return time === TONIGHT ? 'tonight' : 'today';
  return date === addDays(today, 1) ? 'tomorrow' : null;
}
