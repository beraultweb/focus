import { cx } from '../cx';
import { Check } from './Check';
import { DeadlineTag, type DeadlineLevel } from './DeadlineTag';

export interface PriorityCardProps {
  rank: 1 | 2 | 3;
  title?: string;
  deadline?: string;
  deadlineLevel?: DeadlineLevel;
  done?: boolean;
  onToggle?: () => void;
  empty?: boolean;
  onPick?: () => void;
  className?: string;
}

export function PriorityCard({
  rank,
  title,
  deadline,
  deadlineLevel,
  done,
  onToggle,
  empty,
  onPick,
  className,
}: PriorityCardProps) {
  if (empty) {
    return (
      <button type="button" className={cx('en-prio', 'en-prio-empty', className)} onClick={onPick}>
        <span className="en-prio-num" aria-hidden>
          {rank}
        </span>
        <span className="en-prio-body">
          <span>{title || 'Choisir une priorité'}</span>
        </span>
      </button>
    );
  }
  return (
    <div className={cx('en-prio', done && 'en-prio-done', className)}>
      <span className="en-prio-num" aria-label={`Priorité ${rank}`}>
        {rank}
      </span>
      <div className="en-prio-body">
        <p className="en-prio-title">{title}</p>
        {deadline ? (
          <DeadlineTag level={done ? 'calm' : deadlineLevel || 'calm'}>{deadline}</DeadlineTag>
        ) : null}
      </div>
      <Check done={done} title={title} onToggle={onToggle} />
    </div>
  );
}
