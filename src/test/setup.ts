import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { db } from '../data/db';

// A live query still reading when a test ends fails once the next test wipes the database
// (the app itself never closes it). Unmount first, then let those reads finish.
afterEach(async () => {
  cleanup();
  if (vi.isFakeTimers()) return;
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r, 0));
    if (db.isOpen()) await db.transaction('r', db.tables, () => {});
  }
});
