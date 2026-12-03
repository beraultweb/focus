import type { ReactNode } from 'react';
import { cx } from '../cx';
import { Button } from './Button';

export interface CoachMessageProps {
  tone?: 'calm' | 'insist';
  from?: string;
  children: ReactNode;
  actions?: Array<{ label: string; onClick?: () => void }>;
  className?: string;
}

export function CoachMessage({
  tone = 'calm',
  from,
  children,
  actions,
  className,
}: CoachMessageProps) {
  return (
    <div
      className={cx('en-coach', tone === 'insist' && 'en-coach-insist', className)}
      role="status"
    >
      <span className="en-coach-mark" aria-hidden />
      <div className="en-coach-body">
        <p className="en-coach-who">{from || 'Coach'}</p>
        <p className="en-coach-text">{children}</p>
        {actions && actions.length ? (
          <div className="en-coach-actions">
            {actions.map((a, i) => (
              <Button key={i} variant={i === 0 ? 'primary' : 'ghost'} onClick={a.onClick}>
                {a.label}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
