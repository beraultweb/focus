import type { Recurrence, Task, TaskStatus } from '../data/types';

/** A row of public.tasks as Supabase sends and receives it. */
export interface TaskRow {
  id: string;
  user_id: string;
  title: string;
  note: string | null;
  date: string | null;
  time: string | null;
  deadline_at: string | null;
  needs_prep: boolean;
  is_priority: boolean;
  estimate_min: number | null;
  status: TaskStatus;
  done_at: string | null;
  position: number;
  recurrence: Recurrence | null;
  template_id: string | null;
  created_at: string;
  updated_at?: string | null;
  client_updated_at: string;
  deleted_at: string | null;
}

/** Local task → row to upsert. updated_at is left to the server. */
export function toRow(t: Task, userId: string): TaskRow {
  return {
    id: t.id,
    user_id: t.userId ?? userId,
    title: t.title,
    note: t.note,
    date: t.date,
    time: t.time,
    deadline_at: t.deadlineAt,
    needs_prep: t.needsPrep,
    is_priority: t.isPriority,
    estimate_min: t.estimateMin,
    status: t.status,
    done_at: t.doneAt,
    position: t.position,
    recurrence: t.recurrence,
    template_id: t.templateId,
    created_at: t.createdAt,
    client_updated_at: t.clientUpdatedAt,
    deleted_at: t.deletedAt,
  };
}

export function fromRow(r: TaskRow): Task {
  return {
    id: r.id,
    userId: r.user_id,
    title: r.title,
    note: r.note,
    date: r.date,
    time: r.time ? r.time.slice(0, 5) : null,
    deadlineAt: r.deadline_at,
    needsPrep: r.needs_prep,
    isPriority: r.is_priority,
    estimateMin: r.estimate_min,
    status: r.status,
    doneAt: r.done_at,
    position: r.position,
    recurrence: r.recurrence,
    templateId: r.template_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at ?? null,
    clientUpdatedAt: r.client_updated_at,
    deletedAt: r.deleted_at,
  };
}
