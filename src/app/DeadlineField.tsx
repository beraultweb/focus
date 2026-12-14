import { useId } from 'react';
import { useNow } from '../lib/useToday';
import { IconButton } from '../ui/encre';

/**
 * « Échéance » : a date-and-time field with a button to empty it (iOS has no way to clear the
 * field itself). `value` is the field's text; `onCommit` gets the final text when the field is
 * left or emptied, so the turns of the iOS wheel in between are not saved one by one.
 */
export function DeadlineField({
  value,
  onChange,
  onCommit,
}: {
  value: string;
  onChange: (value: string) => void;
  onCommit?: (value: string) => void;
}) {
  const id = useId();
  const now = useNow();
  // The field's text is local time, « 2026-12-10T18:00 ».
  const warning = !value
    ? null
    : value.endsWith('T00:00')
      ? "Minuit, c'est déjà le jour suivant. Pour finir ce soir, choisis 23 h 59 ou plus tôt."
      : new Date(value).getTime() < now.getTime()
        ? 'Cette échéance est déjà passée.'
        : null;
  return (
    <div className="app-field">
      <label htmlFor={id} className="app-field-label">
        Échéance
      </label>
      <div className="app-input-row">
        <input
          id={id}
          type="datetime-local"
          className="app-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={(e) => onCommit?.(e.target.value)}
        />
        {value ? (
          <IconButton
            label="Retirer l'échéance"
            icon="x"
            tone="soft"
            onClick={() => {
              onChange('');
              onCommit?.('');
            }}
          />
        ) : null}
      </div>
      {warning ? <p className="app-muted">{warning}</p> : null}
    </div>
  );
}
