import { useEffect, useState } from 'react';
import { ensureOccurrences } from '../data/recurrence';
import { setTaskProject, useProjects } from '../data/projects';
import { deleteTask, setPriority, updateTask } from '../data/tasks';
import type { Task } from '../data/types';
import { fromLocalInput, localDate, toLocalInput } from '../lib/dates';
import { nextReminder } from '../../supabase/functions/_shared/reminders.ts';
import { useSettings } from '../data/settings';
import { formatDuration, formatNextReminder } from '../lib/format';
import { useNow } from '../lib/useToday';
import { accountHasPush } from '../push/push';
import { Button, Chip, CoachMessage } from '../ui/encre';
import { PRIORITY_LIMIT_TEXT, starTask, usePriorityNotice } from './priorityNotice';
import { RecurrenceField } from './RecurrenceField';
import { DeadlineField } from './DeadlineField';
import { Sheet } from './Sheet';
import { WHEN_CHIPS, planFor, whenOf } from './when';

const DURATIONS = [15, 30, 45, 60, 90, 120];

/** Everything about one task. Each change is saved at once: there is no Save button. */
export function TaskSheet({ task, onClose }: { task: Task; onClose: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [note, setNote] = useState(task.note ?? '');
  // The field's own text: saved when the field is left (see DeadlineField).
  const [deadline, setDeadline] = useState(task.deadlineAt ? toLocalInput(task.deadlineAt) : '');
  const refused = usePriorityNotice();
  // No device gets the reminders: the sheet says so rather than promise one.
  const [pushOff, setPushOff] = useState(false);
  useEffect(() => {
    let live = true;
    void accountHasPush().then((has) => live && setPushOff(has === false));
    return () => {
      live = false;
    };
  }, []);
  const now = useNow();
  const settings = useSettings();
  // Active projects, and the task's own even when it is closed.
  const projects = (useProjects() ?? []).filter(
    (p) => p.status === 'active' || p.id === task.projectId,
  );
  const next = nextReminder(task.id, now, {
    settings,
    tasks: [task],
    habits: [],
    routines: [],
    logs: [],
  })?.at;
  const today = localDate();
  const isTemplate = task.recurrence !== null && task.date === null;
  const when = whenOf(task.date, task.evening, today);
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
                    save(planFor(c.id, today));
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
          <DeadlineField
            value={deadline}
            onChange={setDeadline}
            onCommit={(value) => {
              const deadlineAt = fromLocalInput(value);
              if (deadlineAt !== task.deadlineAt) save({ deadlineAt });
            }}
          />
          <label className="app-check">
            <input
              type="checkbox"
              checked={task.needsPrep}
              disabled={!task.deadlineAt}
              onChange={(e) => save({ needsPrep: e.target.checked })}
            />
            À préparer la veille
          </label>
          <p className="app-muted">
            {pushOff
              ? 'Pas de rappel : les notifications ne sont activées sur aucun appareil.'
              : formatNextReminder(next ?? null, now, settings.timezone)}
          </p>
        </>
      )}

      <label className="app-field">
        <span className="app-field-label">Projet</span>
        <select
          className="app-input"
          value={task.projectId ?? ''}
          onChange={(e) => void setTaskProject(task.id, e.target.value || null)}
        >
          <option value="">Aucun</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="app-field">
        <legend className="app-field-label">Durée</legend>
        <div className="app-chips">
          {/* A duration set by dragging the timeline shows as its own chip. */}
          {(task.estimateMin && !DURATIONS.includes(task.estimateMin)
            ? [...DURATIONS, task.estimateMin].sort((a, b) => a - b)
            : DURATIONS
          ).map((min) => (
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
