import { cx } from '../cx';

export interface SegmentedOption {
  value: string;
  label: string;
}

export interface SegmentedControlProps {
  label: string;
  options: Array<string | SegmentedOption>;
  value: string;
  onChange?: (value: string) => void;
  block?: boolean;
  className?: string;
}

export function SegmentedControl({
  label,
  options,
  value,
  onChange,
  block,
  className,
}: SegmentedControlProps) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx('en-seg', block && 'en-seg-block', className)}
    >
      {options.map((o) => {
        const v = typeof o === 'string' ? o : o.value;
        const l = typeof o === 'string' ? o : o.label;
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={v === value ? 'true' : 'false'}
            onClick={() => onChange?.(v)}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}
