import { focusState } from '../../supabase/functions/_shared/focus.ts';
import { useCurrentFocus } from '../data/focus';
import { useNow } from '../lib/useToday';
import { Button } from '../ui/encre';

/** The Focus button on Today: launch on the first open priority, or follow the session. */
export function FocusLaunch({
  priorityId,
  onFocus,
}: {
  priorityId: string | null;
  onFocus: (taskId?: string) => void;
}) {
  const now = useNow();
  const current = useCurrentFocus(now);
  let label = 'Lancer un focus';
  if (current) {
    const state = focusState(current, now);
    label =
      state.phase === 'focus' || state.phase === 'paused'
        ? `Focus · ${Math.ceil(state.remainingS / 60)} min`
        : 'Focus · terminé';
  }
  return (
    <div className="app-focus-launch">
      <Button
        variant="secondary"
        icon="focus"
        block
        onClick={() => onFocus(current ? undefined : (priorityId ?? undefined))}
      >
        {label}
      </Button>
    </div>
  );
}
