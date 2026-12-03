import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';
import { Badge } from './Badge';

export type ReviewDecision = 'postpone' | 'reschedule' | 'drop';

const REVIEW: Array<{ v: ReviewDecision; label: string; icon: IconName }> = [
  { v: 'postpone', label: 'Reporter', icon: 'arrow-forward' },
  { v: 'reschedule', label: 'Replanifier', icon: 'calendar-edit' },
  { v: 'drop', label: 'Abandonner', icon: 'trash' },
];

export interface ReviewItemProps {
  title: string;
  priority?: boolean;
  decision?: ReviewDecision;
  onDecide?: (d: ReviewDecision) => void;
  note?: string;
  className?: string;
}

export function ReviewItem({
  title,
  priority,
  decision,
  onDecide,
  note,
  className,
}: ReviewItemProps) {
  return (
    <div className={cx('en-review', className)}>
      <div className="en-review-head">
        <p className="en-review-title">{title}</p>
        {priority ? <Badge tone="neutral">Priorité</Badge> : null}
      </div>
      <div className="en-review-actions" role="group" aria-label={`Que faire de « ${title} » ?`}>
        {REVIEW.map((r) => (
          <button
            key={r.v}
            type="button"
            className={r.v === 'drop' ? 'en-drop' : undefined}
            aria-pressed={decision === r.v ? 'true' : 'false'}
            onClick={() => onDecide?.(r.v)}
          >
            <Icon name={r.icon} />
            {r.label}
          </button>
        ))}
      </div>
      {note ? <span className="en-review-decided">{note}</span> : null}
    </div>
  );
}
