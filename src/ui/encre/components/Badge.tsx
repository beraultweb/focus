import type { ReactNode } from 'react';
import { cx } from '../cx';

export interface BadgeProps {
  tone?: 'accent' | 'ink' | 'neutral';
  children?: ReactNode;
  className?: string;
}

export function Badge({ tone = 'accent', children, className }: BadgeProps) {
  return <span className={cx('en-badge', `en-badge-${tone}`, className)}>{children}</span>;
}
