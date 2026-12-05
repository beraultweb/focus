import { useState } from 'react';
import type { Recurrence } from '../data/types';
import { isoWeekday } from '../data/recurrence';
import { localDate } from '../lib/dates';
import { Chip } from '../ui/encre';

const DAYS = [
  { n: 1, short: 'L', name: 'Lundi' },
  { n: 2, short: 'M', name: 'Mardi' },
  { n: 3, short: 'M', name: 'Mercredi' },
  { n: 4, short: 'J', name: 'Jeudi' },
  { n: 5, short: 'V', name: 'Vendredi' },
  { n: 6, short: 'S', name: 'Samedi' },
  { n: 7, short: 'D', name: 'Dimanche' },
];

/** Jamais · Tous les jours · Certains jours (with the seven weekdays). */
export function RecurrenceField({
  value,
  onChange,
}: {
  value: Recurrence | null;
  onChange: (rec: Recurrence | null) => void;
}) {
  // Quick taps must build on the last tap, not on the saved row that is still on its way.
  const [current, setCurrent] = useState(value);
  const set = (rec: Recurrence | null) => {
    setCurrent(rec);
    onChange(rec);
  };
  const days = current?.freq === 'weekly' ? (current.days ?? []) : [];
  const toggle = (n: number) => {
    const next = days.includes(n) ? days.filter((d) => d !== n) : [...days, n];
    if (next.length) set({ freq: 'weekly', days: next.sort((a, b) => a - b) });
  };
  return (
    <fieldset className="app-field">
      <legend className="app-field-label">Répétition</legend>
      <div className="app-chips">
        <Chip selected={!current} onClick={() => current && set(null)}>
          Jamais
        </Chip>
        <Chip
          selected={current?.freq === 'daily'}
          onClick={() => current?.freq !== 'daily' && set({ freq: 'daily' })}
        >
          Tous les jours
        </Chip>
        <Chip
          selected={current?.freq === 'weekly'}
          onClick={() =>
            current?.freq !== 'weekly' && set({ freq: 'weekly', days: [isoWeekday(localDate())] })
          }
        >
          Certains jours
        </Chip>
      </div>
      {current?.freq === 'weekly' ? <WeekdayChips days={days} onToggle={toggle} /> : null}
    </fieldset>
  );
}

/** L M M J V S D, each a toggle named by its full day for screen readers. */
export function WeekdayChips({
  days,
  onToggle,
}: {
  days: number[];
  onToggle: (isoDay: number) => void;
}) {
  return (
    <div className="app-chips app-weekdays">
      {DAYS.map((d) => (
        <Chip
          key={d.n}
          aria-label={d.name}
          selected={days.includes(d.n)}
          onClick={() => onToggle(d.n)}
        >
          {d.short}
        </Chip>
      ))}
    </div>
  );
}
