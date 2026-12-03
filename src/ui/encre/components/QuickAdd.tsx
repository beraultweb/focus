import { useState, type FormEvent } from 'react';
import { cx } from '../cx';
import { Icon } from '../Icon';

export interface QuickAddProps {
  onAdd?: (task: { title: string; priority: boolean }) => void;
  placeholder?: string;
  allowPriority?: boolean;
  autoFocus?: boolean;
  className?: string;
}

export function QuickAdd({
  onAdd,
  placeholder = 'Ajouter une tâche…',
  allowPriority,
  autoFocus,
  className,
}: QuickAddProps) {
  const [text, setText] = useState('');
  const [prio, setPrio] = useState(false);
  function submit(e?: FormEvent) {
    e?.preventDefault();
    const t = text.trim();
    if (!t) return;
    onAdd?.({ title: t, priority: prio });
    setText('');
    setPrio(false);
  }
  return (
    <form className={cx('en-quick', className)} onSubmit={submit}>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label="Nouvelle tâche"
        enterKeyHint="done"
        autoFocus={autoFocus}
      />
      {allowPriority === false ? null : (
        <button
          type="button"
          className="en-quick-star"
          aria-pressed={prio ? 'true' : 'false'}
          aria-label="Prioritaire"
          title="Prioritaire"
          onClick={() => setPrio(!prio)}
        >
          <Icon name="star" />
        </button>
      )}
      <button
        type="submit"
        className="en-iconbtn en-iconbtn-ink"
        aria-label="Ajouter"
        disabled={!text.trim()}
      >
        <Icon name="arrow-right" />
      </button>
    </form>
  );
}
