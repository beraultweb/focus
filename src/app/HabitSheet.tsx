import { useState, type FormEvent } from 'react';
import {
  archiveHabit,
  createHabit,
  updateHabit,
  useHabit,
  useHabitDoneDates,
  useRoutines,
} from '../data/habits';
import type { Habit } from '../data/types';
import { lastDays } from '../data/streaks';
import { localDate } from '../lib/dates';
import { Button, Chip, Icon, StreakGrid, type IconName } from '../ui/encre';
import { WeekdayChips } from './RecurrenceField';
import { Sheet } from './Sheet';

const ICONS: Array<{ name: IconName; label: string }> = [
  { name: 'sun', label: 'Soleil' },
  { name: 'moon', label: 'Lune' },
  { name: 'drop', label: 'Goutte' },
  { name: 'book', label: 'Livre' },
  { name: 'run', label: 'Course' },
  { name: 'laptop', label: 'Ordinateur' },
  { name: 'focus', label: 'Concentration' },
  { name: 'bell', label: 'Cloche' },
];

/** Name, Enter: the habit is created and its sheet opens for the details. */
export function AddHabitSheet({
  routineId,
  onCreated,
  onClose,
}: {
  routineId: string | null;
  onCreated: (h: Habit) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onCreated(await createHabit({ name, routineId }));
  }
  return (
    <Sheet label="Nouvelle habitude" onClose={onClose}>
      <form className="en-quick" onSubmit={submit}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Méditer, lire, boire de l'eau…"
          aria-label="Nouvelle habitude"
          maxLength={100}
          enterKeyHint="done"
          autoFocus
        />
        <button
          type="submit"
          className="en-iconbtn en-iconbtn-ink"
          aria-label="Ajouter"
          disabled={!name.trim()}
        >
          <Icon name="arrow-right" />
        </button>
      </form>
    </Sheet>
  );
}

/** Everything about one habit; each change is saved at once. */
export function HabitSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const habit = useHabit(id);
  if (!habit || habit.deletedAt || habit.archived) return null;
  return <HabitForm habit={habit} onClose={onClose} />;
}

function HabitForm({ habit, onClose }: { habit: Habit; onClose: () => void }) {
  const [name, setName] = useState(habit.name);
  // Quick taps build on the last tap, not on the saved row still on its way.
  const [days, setDays] = useState(habit.days);
  const routines = useRoutines() ?? [];
  const done = useHabitDoneDates(habit.id) ?? new Set<string>();
  const save = (patch: Parameters<typeof updateHabit>[1]) => void updateHabit(habit.id, patch);
  return (
    <Sheet label={habit.name} onClose={onClose}>
      <input
        className="app-input app-title-input"
        aria-label="Nom"
        value={name}
        maxLength={100}
        onChange={(e) => {
          setName(e.target.value);
          save({ name: e.target.value });
        }}
      />

      <fieldset className="app-field">
        <legend className="app-field-label">Icône</legend>
        <div className="app-chips app-icons">
          {ICONS.map((i) => (
            <Chip
              key={i.name}
              icon={i.name}
              aria-label={i.label}
              selected={habit.icon === i.name}
              onClick={() => save({ icon: habit.icon === i.name ? null : i.name })}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="app-field">
        <legend className="app-field-label">Jours</legend>
        <WeekdayChips
          days={days}
          onToggle={(n) => {
            const next = days.includes(n) ? days.filter((d) => d !== n) : [...days, n];
            setDays(next);
            save({ days: next });
          }}
        />
        <p className="app-muted">
          {days.length ? 'Seulement les jours choisis.' : 'Tous les jours (aucun jour choisi).'}
        </p>
      </fieldset>

      <label className="app-field">
        <span className="app-field-label">Heure de rappel</span>
        <input
          type="time"
          className="app-input"
          value={habit.reminderTime ?? ''}
          onChange={(e) => save({ reminderTime: e.target.value || null })}
        />
      </label>

      <label className="app-field">
        <span className="app-field-label">Routine</span>
        <select
          className="app-input"
          value={habit.routineId ?? ''}
          onChange={(e) => save({ routineId: e.target.value || null })}
        >
          <option value="">Aucune</option>
          {routines.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>

      <div className="app-field">
        <span className="app-field-label">35 derniers jours</span>
        <StreakGrid days={lastDays(habit, done, localDate(), 35)} label="35 derniers jours" />
      </div>

      <Button
        variant="secondary"
        onClick={async () => {
          await archiveHabit(habit.id);
          onClose();
        }}
      >
        Archiver
      </Button>
    </Sheet>
  );
}
