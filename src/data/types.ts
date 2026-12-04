export type TaskStatus = 'open' | 'done' | 'dropped';

export interface Recurrence {
  freq: 'daily' | 'weekly';
  days?: number[];
  interval?: number;
}

/** A task as stored on the device. Mirrors public.tasks in camelCase. */
export interface Task {
  id: string;
  userId: string | null;
  title: string;
  note: string | null;
  date: string | null; // 'YYYY-MM-DD', null = inbox
  time: string | null; // 'HH:MM'
  deadlineAt: string | null;
  needsPrep: boolean;
  isPriority: boolean;
  estimateMin: number | null;
  status: TaskStatus;
  doneAt: string | null;
  position: number;
  recurrence: Recurrence | null;
  templateId: string | null;
  createdAt: string;
  updatedAt: string | null; // set by the server
  clientUpdatedAt: string;
  deletedAt: string | null;
}

export interface OutboxEntry {
  seq?: number;
  table: 'tasks';
  rowId: string;
  queuedAt: string;
}

export interface MetaEntry {
  key: string;
  value: string;
}
