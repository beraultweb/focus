// The timeline's maths: minutes from 00:00, quarter-hour snapping, the hours shown, blocks side
// by side when they overlap, and « Encore 15 min ». Pure: no storage, no clock.

/** One hour on the timeline, in pixels. */
export const HOUR_PX = 64;
/** Blocks are placed and sized by quarter hours. */
export const SNAP_MIN = 15;
/** A task without a duration lasts this long on the timeline. */
export const DEFAULT_BLOCK_MIN = 30;
/** « Encore 15 min » never pushes a task to start later than this. */
export const LAST_START_MIN = 23 * 60 + 45;

const DAY_MIN = 24 * 60;

export interface Range {
  startMin: number;
  endMin: number;
}

export interface Span {
  startMin: number;
  endMin: number;
}

export function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function toHHMM(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function snap(min: number): number {
  return Math.round(min / SNAP_MIN) * SNAP_MIN;
}

export function blockOf(t: { time: string; estimateMin: number | null }): Span {
  const startMin = toMin(t.time);
  return { startMin, endMin: Math.min(startMin + (t.estimateMin ?? DEFAULT_BLOCK_MIN), DAY_MIN) };
}

/**
 * The hours shown: from the end of the quiet hours to their start, in whole hours, widened to
 * show every block. Quiet hours that do not cross midnight leave no clear day: all of it shows.
 */
export function dayRange(s: { quietEnd: string; quietStart: string }, blocks: Span[]): Range {
  const quietEnd = toMin(s.quietEnd);
  const quietStart = toMin(s.quietStart);
  let startMin = quietStart <= quietEnd ? 0 : Math.floor(quietEnd / 60) * 60;
  let endMin = quietStart <= quietEnd ? DAY_MIN : Math.ceil(quietStart / 60) * 60;
  for (const b of blocks) {
    startMin = Math.min(startMin, Math.floor(b.startMin / 60) * 60);
    endMin = Math.max(endMin, Math.min(Math.ceil(b.endMin / 60) * 60, DAY_MIN));
  }
  return { startMin, endMin };
}

export function minToY(min: number, range: Range): number {
  return ((min - range.startMin) / 60) * HOUR_PX;
}

export function yToMin(y: number, range: Range): number {
  return range.startMin + (y / HOUR_PX) * 60;
}

/**
 * Columns for blocks that overlap: each overlapping group shares the width, and each block
 * takes the first column free at its start.
 */
export function layoutBlocks<T extends { id: string } & Span>(
  items: T[],
): Array<T & { column: number; columns: number }> {
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  const out: Array<T & { column: number; columns: number }> = [];
  let group: Array<T & { column: number; columns: number }> = [];
  let groupEnd = -1;
  const close = () => {
    const columns = Math.max(0, ...group.map((b) => b.column)) + 1;
    for (const b of group) b.columns = columns;
    out.push(...group);
    group = [];
  };
  for (const item of sorted) {
    if (group.length && item.startMin >= groupEnd) close();
    const busy = new Set(group.filter((b) => b.endMin > item.startMin).map((b) => b.column));
    let column = 0;
    while (busy.has(column)) column++;
    group.push({ ...item, column, columns: 1 });
    groupEnd = Math.max(groupEnd, item.endMin);
  }
  if (group.length) close();
  return out;
}

/**
 * « Encore 15 min »: the task gets `extra` more minutes; the blocks after it move by `extra`,
 * one after the other, only while they would overlap. A gap stops the chain.
 */
export function extendPlan(
  tasks: Array<{ id: string } & Span>,
  id: string,
  extra = SNAP_MIN,
): { estimateMin: number; moves: Array<{ id: string; time: string }> } {
  const task = tasks.find((t) => t.id === id);
  if (!task) return { estimateMin: extra, moves: [] };
  let frontier = task.endMin + extra;
  const moves: Array<{ id: string; time: string }> = [];
  const later = tasks
    .filter((t) => t.id !== id && t.startMin >= task.startMin)
    .sort((a, b) => a.startMin - b.startMin);
  for (const t of later) {
    if (t.startMin >= frontier) break;
    const start = Math.min(t.startMin + extra, LAST_START_MIN);
    moves.push({ id: t.id, time: toHHMM(start) });
    frontier = Math.max(frontier, start + (t.endMin - t.startMin));
  }
  return { estimateMin: task.endMin - task.startMin + extra, moves };
}

/** Open, placed, and its block ended before now (local time). */
export function isLate(
  t: { status: string; date: string | null; time: string | null; estimateMin: number | null },
  now: Date,
): boolean {
  if (t.status !== 'open' || !t.date || !t.time) return false;
  const [y, mo, d] = t.date.split('-').map(Number);
  const { endMin } = blockOf({ time: t.time, estimateMin: t.estimateMin });
  return new Date(y, mo - 1, d, 0, endMin).getTime() < now.getTime();
}
