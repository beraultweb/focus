import Dexie, { type EntityTable } from 'dexie';
import type { MetaEntry, OutboxEntry, Task } from './types';

export class FocusDB extends Dexie {
  tasks!: EntityTable<Task, 'id'>;
  outbox!: EntityTable<OutboxEntry, 'seq'>;
  meta!: EntityTable<MetaEntry, 'key'>;

  constructor() {
    super('focus');
    this.version(1).stores({
      tasks: 'id, date, status, updatedAt, deletedAt',
      outbox: '++seq, rowId',
      meta: 'key',
    });
  }
}

export const db = new FocusDB();

/** Fired after every local write, so the sync engine can push soon. */
export const localWrites = new EventTarget();
