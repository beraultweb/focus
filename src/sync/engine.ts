import { localWrites } from '../data/db';
import type { SyncBackend } from './backend';
import { applyRemote } from './apply';
import { pullChanges } from './pull';
import { pushOutbox } from './push';

export interface SyncOptions {
  intervalMs?: number;
  debounceMs?: number;
  /** Called after each pull that worked. */
  onPulled?: () => void;
}

/**
 * Keeps the local database and the server in step: push then pull at start, when the network
 * comes back, when the app comes to the foreground, every 15 s and shortly after each local write.
 * Does nothing (and keeps the outbox) while nobody is signed in. Returns a stop function.
 */
export function startSync(
  backend: SyncBackend,
  getUserId: () => string | null,
  { intervalMs = 15_000, debounceMs = 500, onPulled }: SyncOptions = {},
): () => void {
  let running = false;
  let again = false;
  let stopped = false;
  let unsubscribe: (() => void) | null = null;
  let debounce: ReturnType<typeof setTimeout> | undefined;

  async function cycle() {
    const userId = getUserId();
    if (stopped || !userId) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      if (!unsubscribe)
        unsubscribe = backend.subscribe(userId, (table, row) => void applyRemote(table, [row]));
      await pushOutbox(backend, userId);
      await pullChanges(backend);
      onPulled?.();
    } catch {
      // Offline or server error: the outbox is kept and the next trigger retries.
    } finally {
      running = false;
      if (again) {
        again = false;
        void cycle();
      }
    }
  }

  const run = () => void cycle();
  const onVisible = () => {
    if (document.visibilityState === 'visible') run();
  };
  const onWrite = () => {
    clearTimeout(debounce);
    debounce = setTimeout(run, debounceMs);
  };

  window.addEventListener('online', run);
  document.addEventListener('visibilitychange', onVisible);
  localWrites.addEventListener('write', onWrite);
  const timer = setInterval(run, intervalMs);
  run();

  return () => {
    stopped = true;
    clearInterval(timer);
    clearTimeout(debounce);
    window.removeEventListener('online', run);
    document.removeEventListener('visibilitychange', onVisible);
    localWrites.removeEventListener('write', onWrite);
    unsubscribe?.();
  };
}
