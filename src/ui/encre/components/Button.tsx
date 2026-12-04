import type { ButtonHTMLAttributes } from 'react';
import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
  block?: boolean;
  icon?: IconName;
}

export function Button({
  variant = 'primary',
  size = 'md',
  block,
  icon,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'en-btn',
        `en-btn-${variant}`,
        size === 'lg' && 'en-btn-lg',
        block && 'en-btn-block',
        className,
      )}
    >
      {icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}
