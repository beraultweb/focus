import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { HOUR_PX, SNAP_MIN, snap, toHHMM, yToMin, type Range } from '../lib/timeline';

/** A mouse drag starts past this many pixels. */
const MOUSE_SLOP_PX = 4;
/** A finger lifts a block after this long still… */
const PRESS_MS = 300;
/** …moving no more than this: more is a scroll. */
const TOUCH_SLOP_PX = 8;
/** Near the top or bottom of the screen, the page scrolls by itself. */
const EDGE_PX = 40;
const EDGE_STEP_PX = 8;

export interface Preview {
  id: string;
  startMin: number;
  endMin: number;
}

type Mode = 'move' | 'resize' | 'chip';

interface Drag {
  mode: Mode;
  id: string;
  pointerId: number;
  touch: boolean;
  startX: number;
  startY: number;
  startScroll: number;
  startMin: number;
  endMin: number;
  lifted: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  preview: Preview | null;
  lastX: number;
  lastY: number;
}

const scrollTop = () => window.scrollY || document.documentElement.scrollTop || 0;

/**
 * Dragging on the timeline, with the mouse and the finger alike (Pointer Events). A mouse drag
 * starts after a few pixels; a finger first holds still for 300 ms, so a swipe keeps scrolling
 * the page. Blocks move and resize by quarter hours; a chip from a band is placed where it is
 * let go. Letting go outside the timeline cancels; on « À placer », the hour is taken away.
 */
export function useBlockDrag(opts: {
  range: Range;
  gridRef: RefObject<HTMLElement | null>;
  disabled: boolean;
  onDrop: (id: string, time: string | null, estimateMin?: number) => void;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null);
  // The latest range and callbacks, for the window listeners of a drag under way.
  const live = useRef(opts);
  useLayoutEffect(() => {
    live.current = opts;
  });
  const frame = useRef<number | null>(null);
  const cleanup = useRef<() => void>(() => {});

  useEffect(() => () => cleanup.current(), []);

  // Once lifted, the finger drags the block, not the page. iOS only honours preventDefault from a
  // non-passive touchmove listener already there when the finger lands, so it is set up front.
  useEffect(() => {
    const onTouchMove = (ev: TouchEvent) => {
      if (drag.current?.lifted) ev.preventDefault();
    };
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => window.removeEventListener('touchmove', onTouchMove);
  }, []);

  const end = () => {
    const d = drag.current;
    if (d?.timer) clearTimeout(d.timer);
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    drag.current = null;
    cleanup.current();
    cleanup.current = () => {};
    setPreview(null);
    setLifted(null);
  };

  /** Where the pointer puts the block now, from the pointer and the page's scroll. */
  const follow = (d: Drag, x: number, y: number) => {
    const { range, gridRef } = live.current;
    const length = d.endMin - d.startMin;
    let next: Preview | null;
    if (d.mode === 'chip') {
      const top = gridRef.current?.getBoundingClientRect().top ?? 0;
      const start = snap(yToMin(y - top, range));
      const clamped = Math.min(Math.max(start, range.startMin), range.endMin - length);
      next = { id: d.id, startMin: clamped, endMin: clamped + length };
    } else {
      const dy = y + scrollTop() - (d.startY + d.startScroll);
      const dMin = (dy / HOUR_PX) * 60;
      if (d.mode === 'resize') {
        const endMin = Math.min(
          Math.max(snap(d.endMin + dMin), d.startMin + SNAP_MIN),
          range.endMin,
        );
        next = { id: d.id, startMin: d.startMin, endMin };
      } else {
        const start = Math.min(
          Math.max(snap(d.startMin + dMin), range.startMin),
          range.endMin - length,
        );
        next = { id: d.id, startMin: start, endMin: start + length };
      }
    }
    d.preview = next;
    d.lastX = x;
    d.lastY = y;
    setPreview(next);
  };

  const lift = (d: Drag) => {
    d.lifted = true;
    setLifted(d.id);
    navigator.vibrate?.(10);
    follow(d, d.lastX, d.lastY);
  };

  const edgeScroll = () => {
    const d = drag.current;
    if (!d?.lifted) return;
    const dir = d.lastY < EDGE_PX ? -1 : d.lastY > window.innerHeight - EDGE_PX ? 1 : 0;
    if (dir) {
      window.scrollBy(0, dir * EDGE_STEP_PX);
      follow(d, d.lastX, d.lastY);
    }
    frame.current = requestAnimationFrame(edgeScroll);
  };

  const drop = (d: Drag, x: number, y: number) => {
    const { onDrop, gridRef } = live.current;
    const hit = document.elementFromPoint?.(x, y) ?? null;
    const onBand = hit?.closest('[data-drop="unplaced"]');
    const onGrid = hit && gridRef.current?.contains(hit);
    const p = d.preview;
    if (onBand) {
      if (d.mode !== 'chip') onDrop(d.id, null);
    } else if (onGrid && p) {
      if (d.mode === 'resize') onDrop(d.id, toHHMM(p.startMin), p.endMin - p.startMin);
      else onDrop(d.id, toHHMM(p.startMin));
    }
    // The click that follows a drag must not open the task.
    const swallow = (e: MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
  };

  const start = (
    mode: Mode,
    item: { id: string; startMin: number; endMin: number },
    e: ReactPointerEvent<HTMLElement>,
  ) => {
    if (live.current.disabled || e.button > 0 || drag.current) return;
    if (mode === 'resize') e.stopPropagation();
    const touch = e.pointerType !== 'mouse';
    const d: Drag = {
      mode,
      id: item.id,
      pointerId: e.pointerId,
      touch,
      startX: e.clientX,
      startY: e.clientY,
      startScroll: scrollTop(),
      startMin: item.startMin,
      endMin: item.endMin,
      lifted: false,
      timer: null,
      preview: null,
      lastX: e.clientX,
      lastY: e.clientY,
    };
    drag.current = d;
    if (touch) d.timer = setTimeout(() => drag.current === d && lift(d), PRESS_MS);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== d.pointerId || drag.current !== d) return;
      const moved = Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY);
      d.lastX = ev.clientX;
      d.lastY = ev.clientY;
      if (!d.lifted) {
        if (d.touch) {
          // Moving before the press is long enough: the finger is scrolling.
          if (moved > TOUCH_SLOP_PX) end();
          return;
        }
        if (moved <= MOUSE_SLOP_PX) return;
        lift(d);
        frame.current = requestAnimationFrame(edgeScroll);
        return;
      }
      if (d.touch && frame.current === null) frame.current = requestAnimationFrame(edgeScroll);
      follow(d, ev.clientX, ev.clientY);
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== d.pointerId || drag.current !== d) return;
      if (d.lifted) {
        follow(d, ev.clientX, ev.clientY);
        drop(d, ev.clientX, ev.clientY);
      }
      end();
    };
    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId === d.pointerId) end();
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') end();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
    cleanup.current = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
    };
  };

  return {
    preview,
    lifted,
    onBlock: (item: Preview) => (e: ReactPointerEvent<HTMLElement>) => start('move', item, e),
    onHandle: (item: Preview) => (e: ReactPointerEvent<HTMLElement>) => start('resize', item, e),
    onChip: (item: Preview) => (e: ReactPointerEvent<HTMLElement>) => start('chip', item, e),
  };
}
