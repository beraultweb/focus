import { useReview } from '../data/reviews';
import { useOverdueTasks } from '../data/tasks';
import { addDays } from '../lib/dates';

/**
 * Top of Today while yesterday's review is not validated and tasks from past days wait for a
 * decision. It replaces the old « Pas encore fait » block: the decisions happen in the review.
 */
export function ReviewBanner({ today, onOpen }: { today: string; onOpen: () => void }) {
  const tasks = useOverdueTasks(today);
  const review = useReview(addDays(today, -1));
  const n = tasks?.length ?? 0;
  if (!n || review !== null) return null;
  return (
    <button type="button" className="app-review-banner" onClick={onOpen}>
      <strong>Bilan d'hier à terminer</strong>
      {` · ${n} ${n > 1 ? 'tâches' : 'tâche'} à décider`}
    </button>
  );
}
