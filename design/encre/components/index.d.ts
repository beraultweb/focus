import type * as React from 'react';
export type IconName = 'plus'|'check'|'x'|'chevron-down'|'chevron-left'|'chevron-right'|'more'|'menu'|'arrow-right'|'clock'|'sun'|'sunset'|'moon'|'todo'|'inbox'|'calendar'|'repeat'|'focus'|'chart'|'user'|'star'|'play'|'pause'|'stop'|'bell'|'drop'|'book'|'run'|'laptop'|'arrow-forward'|'calendar-edit'|'trash';
export interface IconProps { name: IconName | React.ReactNode; className?: string }
export declare function Icon(props: IconProps): React.ReactElement;
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { variant?: 'primary'|'secondary'|'accent'|'ghost'|'danger'; size?: 'md'|'lg'; block?: boolean; icon?: IconName }
export declare function Button(props: ButtonProps): React.ReactElement;
export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { label: string; icon?: IconName; tone?: 'float'|'ink'|'soft' }
export declare function IconButton(props: IconButtonProps): React.ReactElement;
export interface BadgeProps { tone?: 'accent'|'ink'|'neutral'; children?: React.ReactNode; className?: string }
export declare function Badge(props: BadgeProps): React.ReactElement;
export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { icon?: IconName; selected?: boolean }
export declare function Chip(props: ChipProps): React.ReactElement;
export interface SegmentedOption { value: string; label: string }
export interface SegmentedControlProps { label: string; options: Array<string | SegmentedOption>; value: string; onChange?: (value: string) => void; block?: boolean; className?: string }
export declare function SegmentedControl(props: SegmentedControlProps): React.ReactElement;
export interface QuickAddProps { onAdd?: (task: { title: string; priority: boolean }) => void; placeholder?: string; allowPriority?: boolean; autoFocus?: boolean; className?: string }
export declare function QuickAdd(props: QuickAddProps): React.ReactElement;
export interface SectionHeaderProps { label: string; count?: number; tone?: 'neutral'|'accent'; icon?: IconName; expanded?: boolean; onToggle?: () => void; onAdd?: () => void; className?: string }
export declare function SectionHeader(props: SectionHeaderProps): React.ReactElement;
export interface DayProgressProps { done: number; total: number; suffix?: string; label?: string; className?: string }
export declare function DayProgress(props: DayProgressProps): React.ReactElement;
export type DeadlineLevel = 'calm'|'soon'|'now'|'late';
export interface DeadlineTagProps { level?: DeadlineLevel; children?: React.ReactNode; className?: string }
export declare function DeadlineTag(props: DeadlineTagProps): React.ReactElement;
export interface PriorityCardProps { rank: 1|2|3; title?: string; deadline?: string; deadlineLevel?: DeadlineLevel; done?: boolean; onToggle?: () => void; empty?: boolean; onPick?: () => void; className?: string }
export declare function PriorityCard(props: PriorityCardProps): React.ReactElement;
export interface TaskCardProps { title: string; duration?: string; deadline?: string; deadlineLevel?: DeadlineLevel; repeat?: boolean; icon?: IconName; tint?: 'neutral'|'accent'; done?: boolean; onToggle?: () => void; subtasks?: { done: number; total: number }; className?: string }
export declare function TaskCard(props: TaskCardProps): React.ReactElement;
export interface HabitRowProps { title: string; streak?: number; week?: Array<boolean|0|1|null>; time?: string; icon?: IconName; done?: boolean; onToggle?: () => void; className?: string }
export declare function HabitRow(props: HabitRowProps): React.ReactElement;
export type DayState = 'done'|'missed'|'skip';
export interface StreakGridProps { days: Array<DayState | { state: DayState; today?: boolean }>; legend?: boolean; label?: string; className?: string }
export declare function StreakGrid(props: StreakGridProps): React.ReactElement;
export interface CoachMessageProps { tone?: 'calm'|'insist'; from?: string; children: React.ReactNode; actions?: Array<{ label: string; onClick?: () => void }>; className?: string }
export declare function CoachMessage(props: CoachMessageProps): React.ReactElement;
export interface FocusTimerProps { total: number; remaining: number; running?: boolean; phase?: string; task: string; sub?: string; onToggle?: () => void; onStop?: () => void; className?: string }
export declare function FocusTimer(props: FocusTimerProps): React.ReactElement;
export interface ReviewItemProps { title: string; priority?: boolean; decision?: 'postpone'|'reschedule'|'drop'; onDecide?: (d: 'postpone'|'reschedule'|'drop') => void; note?: string; className?: string }
export declare function ReviewItem(props: ReviewItemProps): React.ReactElement;
export interface TabItem { id: string; label: string; icon: IconName; dot?: boolean }
export interface TabBarProps { items: TabItem[]; active: string; onChange?: (id: string) => void; label?: string; className?: string }
export declare function TabBar(props: TabBarProps): React.ReactElement;
declare global { interface Window { Encre: { Icon: typeof Icon; Button: typeof Button; IconButton: typeof IconButton; Badge: typeof Badge; Chip: typeof Chip; SegmentedControl: typeof SegmentedControl; QuickAdd: typeof QuickAdd; SectionHeader: typeof SectionHeader; DayProgress: typeof DayProgress; DeadlineTag: typeof DeadlineTag; PriorityCard: typeof PriorityCard; TaskCard: typeof TaskCard; HabitRow: typeof HabitRow; StreakGrid: typeof StreakGrid; CoachMessage: typeof CoachMessage; FocusTimer: typeof FocusTimer; ReviewItem: typeof ReviewItem; TabBar: typeof TabBar } } }
