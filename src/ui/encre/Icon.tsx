import type { ReactElement, ReactNode } from 'react';
import { cx } from './cx';

export type IconName =
  | 'plus'
  | 'check'
  | 'x'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'more'
  | 'menu'
  | 'arrow-right'
  | 'clock'
  | 'sun'
  | 'sunset'
  | 'moon'
  | 'todo'
  | 'inbox'
  | 'calendar'
  | 'repeat'
  | 'focus'
  | 'chart'
  | 'user'
  | 'star'
  | 'play'
  | 'pause'
  | 'stop'
  | 'bell'
  | 'drop'
  | 'book'
  | 'run'
  | 'laptop'
  | 'arrow-forward'
  | 'calendar-edit'
  | 'trash';

const PATHS: Record<IconName, string> = {
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6L6 18',
  'chevron-down': 'M6 9l6 6 6-6',
  'chevron-left': 'M15 6l-6 6 6 6',
  'chevron-right': 'M9 6l6 6-6 6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  menu: 'M5 9h14M5 15h9',
  'arrow-right': 'M5 12h14M13 6l6 6-6 6',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  sun: 'M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  sunset: 'M3 18h18M7 18a5 5 0 0 1 10 0M12 6v3M5.5 10.5l1.5 1.5M18.5 10.5L17 12',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  todo: 'M5 5h14v14H5zM8.5 12l2.5 2.5 4.5-5',
  inbox: 'M4 13l2.5-8h11L20 13v6H4zM4 13h5l1 2h4l1-2h5',
  calendar: 'M4 7h16v13H4zM4 11h16M8 4v4M16 4v4',
  repeat: 'M17 4l3 3-3 3M4 11V9a2 2 0 0 1 2-2h14M7 20l-3-3 3-3M20 13v2a2 2 0 0 1-2 2H4',
  focus: 'M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4',
  chart: 'M5 19V11M12 19V5M19 19v-6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0',
  star: 'M12 4l2.4 5 5.3.6-3.9 3.6 1 5.3L12 16l-4.8 2.5 1-5.3-3.9-3.6 5.3-.6z',
  play: 'M8 5.5v13l10.5-6.5z',
  pause: 'M8 5v14M16 5v14',
  stop: 'M6.5 6.5h11v11h-11z',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  drop: 'M12 3.5s-6 6.5-6 10.5a6 6 0 0 0 12 0c0-4-6-10.5-6-10.5z',
  book: 'M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2zM5 20a2 2 0 0 1 2-2h12v3H7',
  run: 'M13 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM8 21l3-6 3 2v5M7 12l3-3 4 1 2 3 3 1',
  laptop: 'M5 6h14v10H5zM3 19h18',
  'arrow-forward': 'M5 12h12M13 7l5 5-5 5',
  'calendar-edit': 'M4 7h16v13H4zM4 11h16M8 4v4M16 4v4M10 16h4',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
};

export interface IconProps {
  name: IconName | ReactNode;
  className?: string;
}

export function Icon({ name, className }: IconProps): ReactElement {
  if (name && typeof name !== 'string') return <>{name}</>;
  const key = (typeof name === 'string' && name in PATHS ? name : 'plus') as IconName;
  const filled = key === 'play' || key === 'stop';
  return (
    <svg
      className={cx('en-ico', className)}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={key === 'more' ? 3.5 : key === 'pause' ? 2.6 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={PATHS[key]} />
    </svg>
  );
}
