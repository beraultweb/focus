import type { ReactNode } from 'react';
import { cx } from '../cx';
import { Icon } from '../Icon';

export type DeadlineLevel = 'calm' | 'soon' | 'now' | 'late';

const WORD: Partial<Record<DeadlineLevel, string>> = { late: 'En retard', now: 'Maintenant' };

export interface DeadlineTagProps {
  level?: DeadlineLevel;
  children?: ReactNode;
  className?: string;
}

export function DeadlineTag({ level = 'calm', children, className }: DeadlineTagProps) {
  const word = WORD[level];
  return (
    <span className={cx('en-deadline', `en-deadline-${level}`, className)}>
      <Icon name="clock" />
      {word && !children ? word : word ? `${word} · ` : ''}
      {children}
    </span>
  );
}
