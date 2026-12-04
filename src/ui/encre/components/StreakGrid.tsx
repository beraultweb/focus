import { cx } from '../cx';

export type DayState = 'done' | 'missed' | 'skip';

export interface StreakGridProps {
  days: Array<DayState | { state: DayState; today?: boolean }>;
  legend?: boolean;
  label?: string;
  className?: string;
}

export function StreakGrid({ days, legend, label, className }: StreakGridProps) {
  return (
    <div className={className}>
      <div className="en-grid" role="img" aria-label={label || "Historique de l'habitude"}>
        {days.map((d, i) => {
          const st = typeof d === 'object' ? d.state : d;
          const today = typeof d === 'object' && d.today;
          return (
            <i
              key={i}
              className={cx(st === 'done' && 'done', st === 'skip' && 'skip', today && 'today')}
            />
          );
        })}
      </div>
      {legend === false ? null : (
        <div className="en-grid-legend">
          <span>
            <i style={{ background: 'var(--ink)' }} />
            Fait
          </span>
          <span>
            <i style={{ background: 'var(--surface-200)' }} />
            Manqué
          </span>
          <span>
            <i style={{ boxShadow: 'inset 0 0 0 1px var(--line)' }} />
            Non prévu
          </span>
        </div>
      )}
    </div>
  );
}
