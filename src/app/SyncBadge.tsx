import { useSyncStatus } from '../sync/useSyncStatus';

export function SyncBadge() {
  const { online, pending } = useSyncStatus();
  let text: string | null = null;
  if (!online) text = 'Hors ligne';
  else if (pending > 0) text = `${pending} modification${pending > 1 ? 's' : ''} en attente`;
  if (!text) return null;
  return (
    <p className="app-sync" role="status">
      {text}
    </p>
  );
}
