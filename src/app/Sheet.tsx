import type { ReactNode } from 'react';
import { IconButton } from '../ui/encre';

/** Bottom sheet over the current screen. */
export function Sheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="app-sheet-backdrop" onClick={onClose}>
      <div
        className="app-sheet"
        role="dialog"
        aria-label={label}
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
