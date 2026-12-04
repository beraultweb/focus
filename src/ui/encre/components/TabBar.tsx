import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';

export interface TabItem {
  id: string;
  label: string;
  icon: IconName;
  dot?: boolean;
}

export interface TabBarProps {
  items: TabItem[];
  active: string;
  onChange?: (id: string) => void;
  label?: string;
  className?: string;
}

export function TabBar({ items, active, onChange, label, className }: TabBarProps) {
  return (
    <nav className={cx('en-tabbar', className)} aria-label={label || 'Navigation'}>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className="en-tab"
          aria-current={it.id === active ? 'page' : undefined}
          onClick={() => onChange?.(it.id)}
        >
          <Icon name={it.icon} />
          {it.label}
          {it.dot ? <span className="en-tab-dot" aria-label="Nouveau" /> : null}
        </button>
      ))}
    </nav>
  );
}
