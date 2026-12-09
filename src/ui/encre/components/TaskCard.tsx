import type { ReactNode } from 'react';
import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';
import { Check } from './Check';
import { DeadlineTag, type DeadlineLevel } from './DeadlineTag';

export interface TaskCardProps {
  title: string;
  duration?: string;
  /** The day it is planned on, when the list mixes several days. */
  day?: string;
  deadline?: string;
  deadlineLevel?: DeadlineLevel;
  repeat?: boolean;
  icon?: IconName;
  tint?: 'neutral' | 'accent';
  done?: boolean;
  onToggle?: () => void;
  subtasks?: { done: number; total: number };
  /** App addition: makes the title area a button that opens the task. */
  onOpen?: () => void;
  className?: string;
}

export function TaskCard({
  title,
  duration,
  day,
  deadline,
  deadlineLevel,
  repeat,
  icon,
  tint,
  done = false,
  onToggle,
  subtasks: sub,
  onOpen,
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
      <Body className="en-task-body" onOpen={onOpen} title={title}>
        <p className="en-task-title">{title}</p>
        <div className="en-task-meta">
          {day ? <span>{day}</span> : null}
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
      </Body>
      <Check done={done} title={title} onToggle={onToggle} />
    </div>
  );
}

function Body({
  className,
  onOpen,
  title,
  children,
}: {
  className: string;
  onOpen?: () => void;
  title: string;
  children: ReactNode;
}) {
  if (!onOpen) return <div className={className}>{children}</div>;
  return (
    <button
      type="button"
      className={cx(className, 'en-task-open')}
      onClick={onOpen}
      aria-label={title}
    >
      {children}
    </button>
  );
}
