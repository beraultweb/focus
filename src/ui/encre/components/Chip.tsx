import type { ButtonHTMLAttributes } from 'react';
import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: IconName;
  selected?: boolean;
}

export function Chip({ icon, selected, className, children, ...rest }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected ? 'true' : 'false'}
      {...rest}
      className={cx('en-chip', className)}
    >
      {icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}
