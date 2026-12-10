import { useEffect, useRef, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { focusDoneS } from '../../supabase/functions/_shared/focus.ts';
import { toggleHabitLog, type DayHabit, type DayHabitGroup } from '../data/habits';
import { useSettings } from '../data/settings';
import { toggleTask } from '../data/tasks';
import { placeTask, useTimelineDay } from '../data/timeline';
import type { Task } from '../data/types';
import { formatDuration } from '../lib/format';
import {
  HOUR_PX,
  blockOf,
  dayRange,
  isLate,
  layoutBlocks,
  minToY,
  snap,
  toHHMM,
  toMin,
  yToMin,
  type Range,
} from '../lib/timeline';
import { useNow } from '../lib/useToday';
import { Badge } from '../ui/encre';
import { Check } from '../ui/encre/components/Check';
import { useBlockDrag, type Preview } from './useBlockDrag';

/** Room for a routine's name and each of its habits, in minutes of the timeline. */
const ROUTINE_HEAD_PX = 26;
const HABIT_ROW_PX = 30;

type Item =
  | { id: string; kind: 'task'; task: Task; startMin: number; endMin: number }
  | {
      id: string;
      kind: 'habits';
      label: string;
      time: string;
      habits: DayHabit[];
      startMin: number;
      endMin: number;
    };

/**
 * Routines and habits that have an hour on this day. A habit of a routine shown at the same hour
 * is not repeated (same rule as the reminders). Their blocks are as tall as their list.
 */
function habitItems(groups: DayHabitGroup[]): Item[] {
  const items: Item[] = [];
  const shownWith = new Map<string, string>(); // routine id → its hour
  const span = (n: number, named: boolean) =>
    Math.max(15, Math.ceil((((named ? ROUTINE_HEAD_PX : 0) + n * HABIT_ROW_PX) / HOUR_PX) * 60));
  for (const g of groups) {
    const time = g.routine?.reminderTime;
    if (!g.routine || !time) continue;
    shownWith.set(g.routine.id, time);
    const startMin = toMin(time);
    items.push({
      id: `routine:${g.routine.id}`,
      kind: 'habits',
      label: g.routine.name,
      time,
      habits: g.habits,
      startMin,
      endMin: startMin + span(g.habits.length, true),
    });
  }
  for (const g of groups) {
    for (const h of g.habits) {
      const time = h.habit.reminderTime;
      if (!time) continue;
      if (h.habit.routineId && shownWith.get(h.habit.routineId) === time) continue;
      const startMin = toMin(time);
      items.push({
        id: `habit:${h.habit.id}`,
        kind: 'habits',
        label: h.habit.name,
        time,
        habits: [h],
        startMin,
        endMin: startMin + span(1, false),
      });
    }
  }
  return items;
}

const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** One day hour by hour: tasks at their hour, routines, focus sessions, and what waits. */
export function Timeline({
  day,
  today,
  onOpen,
  onOpenHabit,
  onAddAt,
  onCheck,
}: {
  day: string;
  today: string;
  onOpen: (t: Task) => void;
  onOpenHabit: (habitId: string) => void;
  onAddAt: (time: string) => void;
  onCheck: (t: Task) => void;
}) {
  const data = useTimelineDay(day);
  const settings = useSettings();
  const now = useNow();
  const gridRef = useRef<HTMLUListElement>(null);
  const focusRef = useRef<HTMLLIElement>(null);
  const scrolledFor = useRef<string | null>(null);
  const loaded = data !== undefined;

  // On opening a day: the « maintenant » line today, the first block otherwise.
  useEffect(() => {
    if (!loaded || scrolledFor.current === day) return;
    scrolledFor.current = day;
    focusRef.current?.scrollIntoView?.({ block: 'center' });
  }, [loaded, day]);

  const readOnly = day < today;
  const isToday = day === today;

  const taskItems: Item[] = (data?.placed ?? []).map((task) => ({
    id: task.id,
    kind: 'task',
    task,
    ...blockOf({ time: task.time!, estimateMin: task.estimateMin }),
  }));
  const sessions = (data?.sessions ?? []).map((s) => {
    const startMin = minutesOf(new Date(s.startedAt));
    const doneMin = Math.max(1, Math.round(focusDoneS(s, now) / 60));
    return { id: s.id, startMin, endMin: Math.min(startMin + doneMin, 24 * 60), doneMin };
  });
  const items = [...taskItems, ...habitItems(data?.habits ?? [])];
  const range: Range = dayRange(settings, [...items, ...sessions]);
  const drag = useBlockDrag({
    range,
    gridRef,
    disabled: readOnly,
    onDrop: (id, time, estimateMin) => void placeTask(id, time, estimateMin),
  });
  if (!data) return null;
  const laid = layoutBlocks(items);
  const height = minToY(range.endMin, range);
  const nowMin = minutesOf(now);
  const showNow = isToday && nowMin >= range.startMin && nowMin <= range.endMin;
  const first = laid.reduce<string | null>(
    (best, b) =>
      best === null || b.startMin < laid.find((x) => x.id === best)!.startMin ? b.id : best,
    null,
  );
  const hours: number[] = [];
  for (let m = range.startMin; m < range.endMin; m += 60) hours.push(m);

  const onEmpty = (e: MouseEvent<HTMLUListElement>) => {
    if (readOnly) return;
    const target = e.target as HTMLElement;
    if (target !== e.currentTarget && !target.classList.contains('app-tl-hour')) return;
    const top = e.currentTarget.getBoundingClientRect().top;
    const min = snap(yToMin(e.clientY - top, range));
    const clamped = Math.min(Math.max(min, range.startMin), range.endMin - 15);
    onAddAt(toHHMM(clamped));
  };

  const place = (b: {
    id: string;
    startMin: number;
    endMin: number;
    column: number;
    columns: number;
  }) => {
    const p = drag.preview?.id === b.id ? drag.preview : b;
    return {
      top: minToY(p.startMin, range),
      height: Math.max(minToY(p.endMin, range) - minToY(p.startMin, range), 16),
      left: `calc(var(--tl-gutter) + (100% - var(--tl-gutter)) * ${b.column / b.columns})`,
      width: `calc((100% - var(--tl-gutter)) / ${b.columns} - 4px)`,
    };
  };
  const chipItem = (t: Task): Preview => ({ id: t.id, startMin: 0, endMin: t.estimateMin ?? 30 });
  const ghost = drag.preview && !laid.some((b) => b.id === drag.preview!.id) ? drag.preview : null;
  const ghostTitle = ghost
    ? [...data.unplaced, ...data.evening].find((t) => t.id === ghost.id)?.title
    : undefined;

  return (
    <div className="app-tl">
      <Band
        label="À placer"
        drop="unplaced"
        tasks={data.unplaced}
        onOpen={onOpen}
        onDown={readOnly ? undefined : (t) => drag.onChip(chipItem(t))}
      />
      <Band
        label="Ce soir"
        drop="evening"
        tasks={data.evening}
        onOpen={onOpen}
        onDown={readOnly ? undefined : (t) => drag.onChip(chipItem(t))}
      />
      {/* A click on the grid itself is a click on an empty slot. */}
      <ul
        ref={gridRef}
        className="app-tl-grid"
        aria-label="Timeline"
        style={{ height }}
        onClick={onEmpty}
      >
        {hours.map((m) => (
          <li key={m} aria-hidden="true" className="app-tl-hour" style={{ top: minToY(m, range) }}>
            {toHHMM(m)}
          </li>
        ))}
        {sessions.map((s) => (
          <li
            key={s.id}
            className="app-tl-focus"
            style={{
              top: minToY(s.startMin, range),
              height: Math.max(minToY(s.endMin, range) - minToY(s.startMin, range), 4),
            }}
          >
            <span>Focus {formatDuration(s.doneMin)}</span>
          </li>
        ))}
        {laid.map((b) => {
          const ref = !isToday && b.id === first ? focusRef : undefined;
          if (b.kind === 'habits') {
            return (
              <li key={b.id} ref={ref} className="app-tl-item" style={place(b)}>
                <div role="group" aria-label={`${b.label}, ${b.time}`} className="app-tl-routine">
                  {b.id.startsWith('routine:') ? (
                    <p className="app-tl-routine-name">{b.label}</p>
                  ) : null}
                  <ul className="app-tl-habits">
                    {b.habits.map((h) => (
                      <li key={h.habit.id}>
                        {isToday ? (
                          <Check
                            done={h.done}
                            title={h.habit.name}
                            onToggle={() => void toggleHabitLog(h.habit.id, day)}
                          />
                        ) : null}
                        <button
                          type="button"
                          className="app-tl-habit"
                          onClick={() => onOpenHabit(h.habit.id)}
                        >
                          {h.habit.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          }
          const t = b.task;
          const from = toHHMM(b.startMin);
          const to = toHHMM(b.endMin === 24 * 60 ? 24 * 60 - 1 : b.endMin);
          const late = !readOnly && isLate(t, now);
          return (
            <li
              key={b.id}
              ref={ref}
              className={`app-tl-item app-tl-block${t.status === 'done' ? ' is-done' : ''}${
                late ? ' is-late' : ''
              }${drag.lifted === b.id ? ' app-tl-lifted' : ''}`}
              style={place(b)}
              onPointerDown={readOnly ? undefined : drag.onBlock(b)}
            >
              {readOnly ? null : (
                <Check
                  done={t.status === 'done'}
                  title={t.title}
                  onToggle={() => void toggleTask(t.id)}
                />
              )}
              <button
                type="button"
                className="app-tl-open"
                aria-label={`${t.title}, ${from} à ${to}`}
                onClick={() => onOpen(t)}
              >
                <span className="app-tl-title">{t.title}</span>
                <span className="app-tl-meta">
                  {from} · {formatDuration(b.endMin - b.startMin)}
                </span>
              </button>
              {t.isPriority ? <Badge>Priorité</Badge> : null}
              {late ? (
                <button
                  type="button"
                  className="app-tl-late"
                  aria-label={`en retard : ${t.title}`}
                  onClick={() => onCheck(t)}
                >
                  en retard
                </button>
              ) : null}
              {/* On a 15-minute block the handle would cover it: a press there moves it. */}
              {readOnly || b.endMin - b.startMin <= 15 ? null : (
                <div
                  role="separator"
                  aria-label={`Durée : ${t.title}`}
                  className="app-tl-handle"
                  onPointerDown={drag.onHandle(b)}
                />
              )}
            </li>
          );
        })}
        {ghost ? (
          <li
            className="app-tl-item app-tl-block app-tl-lifted"
            style={place({ ...ghost, column: 0, columns: 1 })}
            aria-hidden="true"
          >
            <span className="app-tl-title">{ghostTitle}</span>
            <span className="app-tl-meta">{toHHMM(ghost.startMin)}</span>
          </li>
        ) : null}
        {showNow ? (
          <li
            ref={focusRef}
            className="app-tl-now"
            style={{ top: minToY(nowMin, range) }}
            aria-label={`maintenant, ${toHHMM(nowMin)}`}
          >
            <span>maintenant</span>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/** « À placer » or « Ce soir »: tasks of the day with no hour, as chips. */
function Band({
  label,
  drop,
  tasks,
  onOpen,
  onDown,
}: {
  label: string;
  drop: 'unplaced' | 'evening';
  tasks: Task[];
  onOpen: (t: Task) => void;
  /** Starts dragging a chip onto the timeline. */
  onDown?: (t: Task) => (e: ReactPointerEvent<HTMLElement>) => void;
}) {
  if (!tasks.length) return null;
  return (
    <div className="app-tl-band" data-drop={drop}>
      <p className="app-tl-band-label">
        {label} ({tasks.length})
      </p>
      <ul aria-label={label} className="app-tl-chips">
        {tasks.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              className="app-tl-chip"
              onClick={() => onOpen(t)}
              onPointerDown={onDown?.(t)}
            >
              {t.title}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
