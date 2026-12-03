import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';
import { Check } from './Check';
import { DeadlineTag, type DeadlineLevel } from './DeadlineTag';

export interface TaskCardProps {
  title: string;
  duration?: string;
  deadline?: string;
  deadlineLevel?: DeadlineLevel;
  repeat?: boolean;
  icon?: IconName;
  tint?: 'neutral' | 'accent';
  done?: boolean;
  onToggle?: () => void;
  subtasks?: { done: number; total: number };
  className?: string;
}

export function TaskCard({
  title,
  duration,
  deadline,
  deadlineLevel,
  repeat,
  icon,
  tint,
  done = false,
  onToggle,
  subtasks: sub,
  className,
}: TaskCardProps) {
  const pct = sub && sub.total ? Math.round((sub.done / sub.total) * 100) : 0;
  return (
    <div
      className={cx(
        'en-task',
        tint === 'accent' && 'en-task-accent',
        done && 'en-task-done',
        className,
      )}
    >
      <div className="en-task-disc" aria-hidden>
        <Icon name={icon || 'todo'} />
      </div>
      <div className="en-task-body">
        <p className="en-task-title">{title}</p>
        <div className="en-task-meta">
          {duration ? <span>{duration}</span> : null}
          {deadline ? (
            <DeadlineTag level={done ? 'calm' : deadlineLevel || 'calm'}>{deadline}</DeadlineTag>
          ) : null}
          {repeat ? (
            <span aria-label="Récurrente">
              <Icon name="repeat" className="en-ico-xs" />
            </span>
          ) : null}
          {sub ? (
            <span
              className="en-progress"
              role="progressbar"
              aria-valuenow={sub.done}
              aria-valuemax={sub.total}
              aria-label="Étapes"
            >
              <i style={{ width: `${pct}%` }} />
            </span>
          ) : null}
          {sub ? <span>{`${sub.done}/${sub.total}`}</span> : null}
        </div>
      </div>
      <Check done={done} title={title} onToggle={onToggle} />
    </div>
  );
}
