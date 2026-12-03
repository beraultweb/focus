import type { ButtonHTMLAttributes } from 'react';
import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  icon?: IconName;
  tone?: 'float' | 'ink' | 'soft';
}

export function IconButton({
  label,
  icon = 'plus',
  tone = 'float',
  className,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx(
        'en-iconbtn',
        tone === 'ink' && 'en-iconbtn-ink',
        tone === 'soft' && 'en-iconbtn-sm',
        className,
      )}
    >
      <Icon name={icon} />
    </button>
  );
}
