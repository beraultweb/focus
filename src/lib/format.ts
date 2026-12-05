import { isoWeekday } from '../../supabase/functions/_shared/recurrence.ts';
import {
  addDays,
  formatHour,
  zonedDate,
  zonedTime,
} from '../../supabase/functions/_shared/time.ts';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function toDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/** '2026-12-03' → { weekday: 'Jeudi', dayMonth: '3 décembre' } */
export function formatDayParts(date: string): { weekday: string; dayMonth: string } {
  const d = toDate(date);
  return {
    weekday: capitalize(d.toLocaleDateString('fr-FR', { weekday: 'long' })),
    dayMonth: d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }),
  };
}

/** '2026-12-03' → 'Jeudi 3 décembre' */
export function formatDayTitle(date: string): string {
  const { weekday, dayMonth } = formatDayParts(date);
  return `${weekday} ${dayMonth}`;
}

/** 25 → '25 min', 60 → '1 h', 75 → '1 h 15' */
export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

export { formatHour };

const SHORT_DAYS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];

/** { freq: 'weekly', days: [1, 3, 5] } → 'Lun., mer., ven.'; daily → 'Tous les jours' */
export function formatRecurrence(rec: {
  freq: 'daily' | 'weekly';
  days?: number[];
  interval?: number;
}): string {
  if (rec.freq === 'daily') {
    return rec.interval && rec.interval > 1 ? `Tous les ${rec.interval} jours` : 'Tous les jours';
  }
  const days = [...(rec.days ?? [])].sort((a, b) => a - b);
  if (days.length === 0) return 'Chaque semaine';
  if (days.length === 7) return 'Tous les jours';
  return capitalize(days.map((d) => SHORT_DAYS[d - 1]).join(', '));
}

/** The next reminder of a task: « Prochain rappel : aujourd'hui 13 h 30 », « … demain 8 h », « … jeu. 8 h ». */
export function formatNextReminder(at: Date | null, now: Date, tz: string): string {
  if (!at) return 'Pas de rappel prévu';
  const day = zonedDate(at, tz);
  const today = zonedDate(now, tz);
  const label =
    day === today
      ? "aujourd'hui"
      : day === addDays(today, 1)
        ? 'demain'
        : SHORT_DAYS[isoWeekday(day) - 1];
  return `Prochain rappel : ${label} ${formatHour(zonedTime(at, tz))}`;
}
