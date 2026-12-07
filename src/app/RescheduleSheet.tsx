import { useState } from 'react';
import { rescheduleTask } from '../data/reviews';
import type { Task } from '../data/types';
import { postponeDate } from '../lib/review';
import { Button } from '../ui/encre';
import { Sheet } from './Sheet';

/** « Replanifier » from the review: tomorrow, another day, or back to « À trier ». */
export function RescheduleSheet({
  task,
  day,
  today,
  onMoved,
  onClose,
}: {
  task: Task;
  day: string;
  today: string;
  onMoved: () => void;
  onClose: () => void;
}) {
  const [other, setOther] = useState('');
  // The day after the reviewed one: today when yesterday's review is done in the morning.
  const next = postponeDate(day, today);
  const move = async (date: string | null) => {
    onMoved();
    await rescheduleTask(task.id, date);
    onClose();
  };
  return (
    <Sheet label="Replanifier" onClose={onClose}>
      <p className="app-muted">{task.title}</p>
      <div className="app-review-moves">
        <Button variant="secondary" onClick={() => void move(next)}>
          {next === today ? "Aujourd'hui" : 'Demain'}
        </Button>
        <Button variant="secondary" onClick={() => void move(null)}>
          À trier
        </Button>
      </div>
      <label className="app-field">
        <span className="app-field-label">Autre jour</span>
        <div className="app-input-row">
          <input
            className="app-input"
            type="date"
            min={today}
            value={other}
            onChange={(e) => setOther(e.target.value)}
          />
          <Button disabled={!/^\d{4}-\d{2}-\d{2}$/.test(other)} onClick={() => void move(other)}>
            OK
          </Button>
        </div>
      </label>
    </Sheet>
  );
}
