import { useState, type ReactNode } from 'react';
import { SectionHeader } from '../ui/encre';

/** A titled block that folds away when its header is tapped. */
export function Section({
  label,
  count,
  tone,
  defaultOpen = true,
  children,
}: {
  label: string;
  count?: number;
  tone?: 'neutral' | 'accent';
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="app-block">
      <SectionHeader
        label={label}
        count={count}
        tone={tone}
        expanded={open}
        onToggle={() => setOpen((o) => !o)}
      />
      {open ? children : null}
    </section>
  );
}
