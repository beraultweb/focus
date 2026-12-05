import type { ReactNode } from 'react';
import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';
import { Check } from './Check';

export interface HabitRowProps {
  title: string;
  streak?: number;
  week?: Array<boolean | 0 | 1 | null>;
  time?: string;
  icon?: IconName;
  done?: boolean;
  onToggle?: () => void;
  /** App addition: makes the name area a button that opens the habit. */
  onOpen?: () => void;
  className?: string;
}

export function HabitRow({
  title,
  streak = 0,
  week = [],
  time,
  icon,
  done,
  onToggle,
  onOpen,
  className,
}: HabitRowProps) {
  return (
    <div className={cx('en-habit', done && 'en-habit-done', className)}>
      <div className="en-task-disc" aria-hidden>
        <Icon name={icon || 'repeat'} />
      </div>
      <Body onOpen={onOpen} title={title}>
        <span className="en-habit-title">{title}</span>
        <span className="en-habit-meta">
          <span className={cx('en-streak', !streak && 'en-streak-zero')}>
            {streak ? `Série ${streak} j` : 'Pas de série'}
          </span>
          {week.length ? (
            <span className="en-week" aria-label="7 derniers jours">
              {week.map((w, i) => (
                <i key={i} className={w === 1 || w === true ? 'on' : w === null ? 'off' : ''} />
              ))}
            </span>
          ) : null}
          {time ? <span>{time}</span> : null}
        </span>
      </Body>
      <Check done={done} title={title} onToggle={onToggle} />
    </div>
  );
}

function Body({
  onOpen,
  title,
  children,
}: {
  onOpen?: () => void;
  title: string;
  children: ReactNode;
}) {
  if (!onOpen) return <div className="en-habit-body">{children}</div>;
  return (
    <button
      type="button"
      className="en-habit-body en-task-open"
      onClick={onOpen}
      aria-label={title}
    >
      {children}
    </button>
  );
}
