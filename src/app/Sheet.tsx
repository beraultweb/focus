import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { IconButton } from '../ui/encre';

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

/**
 * Bottom sheet over the current screen. Escape closes it; focus moves in on open, stays inside
 * while it is open, and goes back to what opened it on close.
 */
export function Sheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [opener] = useState(() => document.activeElement as HTMLElement | null);

  // The page behind stays still: on iPhone it would otherwise scroll and pan under the sheet.
  // The installed app ignores overflow: hidden, so the body is also pinned where it was.
  useEffect(() => {
    const root = document.documentElement;
    const body = document.body.style;
    const before = {
      overflow: root.style.overflow,
      position: body.position,
      top: body.top,
      width: body.width,
    };
    const y = window.scrollY;
    root.style.overflow = 'hidden';
    body.position = 'fixed';
    body.top = `-${y}px`;
    body.width = '100%';
    return () => {
      root.style.overflow = before.overflow;
      body.position = before.position;
      body.top = before.top;
      body.width = before.width;
      if (y) window.scrollTo(0, y);
    };
  }, []);

  // With the keyboard open, iOS keeps the full screen height: size the sheet to what is visible.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement.style;
    const update = () => {
      root.setProperty('--vv-height', `${vv.height}px`);
      root.setProperty('--vv-top', `${vv.offsetTop}px`);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      root.removeProperty('--vv-height');
      root.removeProperty('--vv-top');
    };
  }, []);

  useEffect(() => {
    const node = ref.current!;
    if (!node.contains(document.activeElement)) node.focus();
    return () => {
      // Only on a real close: a StrictMode re-run keeps the node in the page.
      if (!node.isConnected && opener?.isConnected) opener.focus();
    };
  }, [opener]);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = [...ref.current!.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === ref.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || active === ref.current)) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="app-sheet-backdrop" onClick={onClose}>
      <div
        ref={ref}
        className="app-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="app-sheet-head">
          <p className="app-sheet-title">{label}</p>
          <IconButton label="Fermer" icon="x" tone="soft" onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
}
