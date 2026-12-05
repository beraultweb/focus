import { useState } from 'react';
import { ensureOccurrences } from '../data/recurrence';
import { deleteTask, setPriority, updateTask } from '../data/tasks';
import type { Task } from '../data/types';
import { localDate } from '../lib/dates';
import { nextReminder } from '../../supabase/functions/_shared/reminders.ts';
import { useSettings } from '../data/settings';
import { formatDuration, formatNextReminder } from '../lib/format';
import { useNow } from '../lib/useToday';
import { Button, Chip, CoachMessage } from '../ui/encre';
import { PRIORITY_LIMIT_TEXT, starTask, usePriorityNotice } from './priorityNotice';
import { RecurrenceField } from './RecurrenceField';
import { Sheet } from './Sheet';
import { TONIGHT, WHEN_CHIPS, planFor, whenOf } from './when';

const DURATIONS = [15, 30, 60, 90];

/** ISO instant → value of an <input type="datetime-local"> in local time. */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${localDate(d)}T${hh}:${mm}`;
}

/** Everything about one task. Each change is saved at once: there is no Save button. */
export function TaskSheet({ task, onClose }: { task: Task; onClose: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [note, setNote] = useState(task.note ?? '');
  const refused = usePriorityNotice();
  const now = useNow();
  const settings = useSettings();
  const next = nextReminder(task.id, now, {
    settings,
    tasks: [task],
    habits: [],
    routines: [],
    logs: [],
  })?.at;
  const today = localDate();
  const isTemplate = task.recurrence !== null && task.date === null;
  const when = whenOf(task.date, task.time, today);
  const save = (patch: Parameters<typeof updateTask>[1]) => void updateTask(task.id, patch);

  return (
    <Sheet label={task.title} onClose={onClose}>
      <input
        className="app-input app-title-input"
        aria-label="Titre"
        value={title}
        maxLength={500}
        onChange={(e) => {
          setTitle(e.target.value);
          save({ title: e.target.value });
        }}
      />

      {isTemplate ? null : (
        <>
          <div className="app-chips">
            <Chip
              icon="star"
              selected={task.isPriority}
              onClick={() =>
                void (task.isPriority ? setPriority(task.id, false) : starTask(task.id))
              }
            >
              Prioritaire
            </Chip>
          </div>
          {refused ? (
            <CoachMessage tone="insist" from="Coach">
              {PRIORITY_LIMIT_TEXT}
            </CoachMessage>
          ) : null}

          <fieldset className="app-field">
            <legend className="app-field-label">Quand</legend>
            <div className="app-chips">
              {WHEN_CHIPS.map((c) => (
                <Chip
                  key={c.id}
                  icon={c.icon}
                  selected={when === c.id}
                  onClick={() => {
                    const plan = planFor(c.id, today);
                    // Leaving « Ce soir » also leaves its 19 h.
                    const time = plan.time ?? (task.time === TONIGHT ? null : undefined);
                    save(time === undefined ? { date: plan.date } : { date: plan.date, time });
                  }}
                >
                  {c.label}
                </Chip>
              ))}
            </div>
            <input
              type="date"
              className="app-input"
              aria-label="Jour"
              value={task.date ?? ''}
              onChange={(e) => save({ date: e.target.value || null })}
            />
          </fieldset>
        </>
      )}

      {task.date !== null || isTemplate ? (
        <label className="app-field">
          <span className="app-field-label">Heure</span>
          <input
            type="time"
            className="app-input"
            value={task.time ?? ''}
            onChange={(e) => save({ time: e.target.value || null })}
          />
        </label>
      ) : null}

      {isTemplate ? null : (
        <>
          <label className="app-field">
            <span className="app-field-label">Échéance</span>
            <input
              type="datetime-local"
              className="app-input"
              value={task.deadlineAt ? toLocalInput(task.deadlineAt) : ''}
              onChange={(e) =>
                save({
                  deadlineAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                })
              }
            />
          </label>
          <label className="app-check">
            <input
              type="checkbox"
              checked={task.needsPrep}
              disabled={!task.deadlineAt}
              onChange={(e) => save({ needsPrep: e.target.checked })}
            />
            À préparer la veille
          </label>
          <p className="app-muted">{formatNextReminder(next ?? null, now, settings.timezone)}</p>
        </>
      )}

      <fieldset className="app-field">
        <legend className="app-field-label">Durée</legend>
        <div className="app-chips">
          {DURATIONS.map((min) => (
            <Chip
              key={min}
              selected={task.estimateMin === min}
              onClick={() => save({ estimateMin: task.estimateMin === min ? null : min })}
            >
              {formatDuration(min)}
            </Chip>
          ))}
        </div>
      </fieldset>

      <RecurrenceField
        value={task.recurrence}
        onChange={async (recurrence) => {
          // A repeating task becomes a template: its days are made from it (Task 4).
          await updateTask(task.id, recurrence ? { recurrence, date: null } : { recurrence });
          if (recurrence) await ensureOccurrences(today);
        }}
      />

      <label className="app-field">
        <span className="app-field-label">Note</span>
        <textarea
          className="app-input app-note"
          rows={3}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            save({ note: e.target.value || null });
          }}
        />
      </label>

      <Button
        variant="danger"
        icon="trash"
        onClick={async () => {
          await deleteTask(task.id);
          onClose();
        }}
      >
        Supprimer
      </Button>
    </Sheet>
  );
}
