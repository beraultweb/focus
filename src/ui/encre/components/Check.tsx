import { Icon } from '../Icon';

export interface CheckProps {
  done?: boolean;
  title?: string;
  onToggle?: () => void;
}

/** Round 1-tap checkbox shared by PriorityCard, TaskCard and HabitRow. */
export function Check({ done, title, onToggle }: CheckProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done ? 'true' : 'false'}
      aria-label={`${done ? 'Décocher : ' : 'Fait : '}${title ?? ''}`}
      className="en-check"
      onClick={onToggle}
    >
      {done ? <Icon name="check" /> : null}
    </button>
  );
}
