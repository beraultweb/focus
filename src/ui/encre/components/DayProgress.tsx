import { cx } from '../cx';

export interface DayProgressProps {
  done: number;
  total: number;
  suffix?: string;
  label?: string;
  className?: string;
}

export function DayProgress({
  done: rawDone,
  total: rawTotal,
  suffix,
  label,
  className,
}: DayProgressProps) {
  const total = rawTotal || 0;
  const done = Math.min(rawDone || 0, total);
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className={cx('en-dayprog', className)}>
      <div className="en-dayprog-top">
        <span className="en-dayprog-pct">{pct} %</span>
        <span className="en-dayprog-meta">{`${done} / ${total} ${suffix ?? 'fait'}`}</span>
      </div>
      <div
        className="en-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={label ?? 'Journée accomplie'}
      >
        <i style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
