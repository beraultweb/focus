import { addDays } from '../lib/dates';
import type { IconName } from '../ui/encre';

export type When = 'today' | 'tonight' | 'tomorrow' | 'someday';

export const WHEN_CHIPS: Array<{ id: When; label: string; icon: IconName }> = [
  { id: 'today', label: "Aujourd'hui", icon: 'sun' },
  { id: 'tonight', label: 'Ce soir', icon: 'moon' },
  { id: 'tomorrow', label: 'Demain', icon: 'calendar' },
  { id: 'someday', label: 'Un jour', icon: 'inbox' },
];

/** The day a chip stands for; « Ce soir » marks the task for the evening, with no hour. */
export function planFor(
  when: When,
  today: string,
): { date: string | null; time?: null; evening: boolean } {
  if (when === 'someday') return { date: null, evening: false };
  if (when === 'tomorrow') return { date: addDays(today, 1), evening: false };
  return when === 'tonight'
    ? { date: today, time: null, evening: true }
    : { date: today, evening: false };
}

/** Which chip a planned task matches, if any. */
export function whenOf(date: string | null, evening: boolean, today: string): When | null {
  if (date === null) return 'someday';
  if (date === today) return evening ? 'tonight' : 'today';
  return date === addDays(today, 1) ? 'tomorrow' : null;
}
