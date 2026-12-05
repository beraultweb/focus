import { createTask, useDayTasks } from '../data/tasks';
import { QuickAdd } from '../ui/encre';
import { notifyPriorityLimit, starTask } from './priorityNotice';
import { Sheet } from './Sheet';

/** Turns one of today's tasks into a priority, or adds a new one as a priority. */
export function PickPrioritySheet({ today, onClose }: { today: string; onClose: () => void }) {
  const candidates = (useDayTasks(today) ?? []).filter((t) => t.status === 'open' && !t.isPriority);
  return (
    <Sheet label="Choisir une priorité" onClose={onClose}>
      <QuickAdd
        autoFocus
        allowPriority={false}
        placeholder="Nouvelle priorité"
        onAdd={async ({ title }) => {
          const task = await createTask({ title, date: today, isPriority: true });
          if (!task.isPriority) notifyPriorityLimit();
          onClose();
        }}
      />
      {candidates.length ? (
        <ul className="app-list app-pick" aria-label="Tâches du jour">
          {candidates.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className="app-pick-item"
                onClick={async () => {
                  await starTask(t.id);
                  onClose();
                }}
              >
                {t.title}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </Sheet>
  );
}
