import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { finishFocus } from '../data/focus';
import type { FocusSession, Task } from '../data/types';
import { Button } from '../ui/encre';
import { Sheet } from './Sheet';

/** « Qu'as-tu accompli ? »: tick the tasks done, add a word, or skip. Closes the session. */
export function FocusOutcomeSheet({ session }: { session: FocusSession }) {
  const tasks = useLiveQuery(
    async () =>
      (await db.tasks.bulkGet(session.taskIds)).filter((t): t is Task => !!t && !t.deletedAt),
    [session.id],
  );
  const [done, setDone] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  async function finish(outcome: { doneTaskIds: string[]; note: string | null }) {
    if (saving) return;
    setSaving(true);
    await finishFocus(session.id, outcome);
  }
  const skip = () => void finish({ doneTaskIds: [], note: null });

  return (
    <Sheet label="Qu'as-tu accompli ?" onClose={skip}>
      <fieldset className="app-field">
        <legend className="app-field-label">Tâches faites</legend>
        {(tasks ?? []).map((t) => {
          const already = t.status === 'done';
          return (
            <label key={t.id} className="app-check">
              <input
                type="checkbox"
                checked={already || done.includes(t.id)}
                disabled={already}
                onChange={(e) =>
                  setDone((d) => (e.target.checked ? [...d, t.id] : d.filter((x) => x !== t.id)))
                }
              />
              {t.title}
            </label>
          );
        })}
      </fieldset>
      <label className="app-field">
        <span className="app-field-label">Note</span>
        <textarea
          className="app-input app-note"
          maxLength={2000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <div className="app-row app-focus-actions">
        <Button variant="ghost" onClick={skip} disabled={saving}>
          Passer
        </Button>
        <Button
          onClick={() => void finish({ doneTaskIds: done, note: note.trim() || null })}
          disabled={saving}
        >
          Valider
        </Button>
      </div>
    </Sheet>
  );
}
