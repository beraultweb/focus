import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    /** Path of a blank, already initialised PGlite data directory (a tar file). */
    pgliteTemplate: string;
  }
}

/**
 * Vitest global setup: starts PGlite once for the whole run and saves its blank data directory.
 * Starting PGlite (its initdb) is the slow part, 0.4 s alone and several seconds when every
 * worker does it at once; restoring this snapshot takes well under 0.1 s. The snapshot holds no
 * schema, so a new or edited migration is always picked up (see `migratedDb` in helpers.ts).
 */
export default async function setup(project: TestProject) {
  // In Vitest's main process nothing else is pending yet, and PGlite's start-up does not keep
  // Node's event loop alive: without this timer Node exits, silently and with code 0, mid-way.
  const keepAlive = setInterval(() => {}, 1000);
  let dump: Blob;
  try {
    const db = await PGlite.create();
    dump = await db.dumpDataDir('none');
    await db.close();
  } finally {
    clearInterval(keepAlive);
  }
  const dir = mkdtempSync(join(tmpdir(), 'focus-pglite-'));
  const file = join(dir, 'template.tar');
  writeFileSync(file, new Uint8Array(await dump.arrayBuffer()));
  project.provide('pgliteTemplate', file);
  return () => rmSync(dir, { recursive: true, force: true });
}
