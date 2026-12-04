import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';

export interface SectionHeaderProps {
  label: string;
  count?: number;
  tone?: 'neutral' | 'accent';
  icon?: IconName;
  expanded?: boolean;
  onToggle?: () => void;
  onAdd?: () => void;
  className?: string;
}

export function SectionHeader({
  label,
  count,
  tone,
  icon,
  expanded = true,
  onToggle,
  onAdd,
  className,
}: SectionHeaderProps) {
  const text = label + (count != null ? ` (${count})` : '');
  return (
    <div className={cx('en-section', tone === 'accent' && 'en-section-accent', className)}>
      <button
        type="button"
        className="en-section-toggle"
        aria-expanded={expanded ? 'true' : 'false'}
        onClick={onToggle}
      >
        {icon ? <Icon name={icon} /> : null}
        {text}
        <Icon name="chevron-down" className="en-chev" />
      </button>
      {onAdd ? (
        <button
          type="button"
          className="en-section-add"
          aria-label={`Ajouter dans ${label}`}
          onClick={onAdd}
        >
          <Icon name="plus" />
        </button>
      ) : null}
    </div>
  );
}
