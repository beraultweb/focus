import { useSyncStatus } from '../sync/useSyncStatus';

export function SyncBadge() {
  const { online, pending, rejected } = useSyncStatus();
  let text: string | null = null;
  if (!online) text = 'Hors ligne';
  else if (rejected > 0)
    text = `${rejected} modification${rejected > 1 ? 's' : ''} refusée${rejected > 1 ? 's' : ''} par le serveur`;
  else if (pending > 0) text = `${pending} modification${pending > 1 ? 's' : ''} en attente`;
  if (!text) return null;
  return (
    <p className="app-sync" role="status">
      {text}
    </p>
  );
}
