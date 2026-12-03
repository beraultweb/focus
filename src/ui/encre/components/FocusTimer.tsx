import { cx } from '../cx';
import { IconButton } from './IconButton';

export interface FocusTimerProps {
  total: number;
  remaining: number;
  running?: boolean;
  phase?: string;
  task: string;
  sub?: string;
  onToggle?: () => void;
  onStop?: () => void;
  className?: string;
}

function fmt(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function FocusTimer({
  total: rawTotal,
  remaining,
  running,
  phase,
  task,
  sub,
  onToggle,
  onStop,
  className,
}: FocusTimerProps) {
  const total = rawTotal || 1500;
  const left = remaining ?? total;
  const R = 116;
  const C = 2 * Math.PI * R;
  const frac = Math.max(0, Math.min(1, left / total));
  return (
    <section className={cx('en-focus', className)} aria-label="Session focus">
      <p className="en-focus-phase">{phase || 'Focus'}</p>
      <div className="en-focus-ring">
        <svg viewBox="0 0 248 248" aria-hidden>
          <circle className="trk" cx={124} cy={124} r={R} fill="none" strokeWidth={6} />
          <circle
            className="val"
            cx={124}
            cy={124}
            r={R}
            fill="none"
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - frac)}
          />
        </svg>
        <span className="en-focus-time" role="timer" aria-live="off">
          {fmt(left)}
        </span>
      </div>
      <div>
        <p className="en-focus-task">{task}</p>
        {sub ? <p className="en-focus-sub">{sub}</p> : null}
      </div>
      <div className="en-focus-ctrl">
        <IconButton label="Arrêter" icon="stop" onClick={onStop} />
        <IconButton
          label={running ? 'Pause' : 'Reprendre'}
          icon={running ? 'pause' : 'play'}
          className="en-iconbtn-main"
          onClick={onToggle}
        />
      </div>
    </section>
  );
}
