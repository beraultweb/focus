import 'fake-indexeddb/auto';
import { db } from './db';
import { closeDay, postponeTask, rescheduleTask, reviewId, validateReview } from './reviews';
import { createTask, listUndecided, toggleTask } from './tasks';
import type { ReviewSummary } from './types';
import { saveRow } from './write';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const get = async (id: string) => (await db.tasks.get(id))!;

const summary = (percent: number): ReviewSummary => ({
  percent,
  done: 1,
  total: 2,
  priorities: { done: 0, total: 0 },
  focusMin: 0,
  habits: { done: 0, total: 0 },
});

test('undecided tasks are every open task up to the day, oldest first, without missed repeats', async () => {
  await createTask({ title: '7th', date: '2026-12-07' });
  await createTask({ title: '5th', date: '2026-12-05' });
  const done = await createTask({ title: 'done', date: '2026-12-07' });
  await db.tasks.update(done.id, { status: 'done' });
  await createTask({ title: '8th', date: '2026-12-08' });
  const occ = await createTask({ title: 'repeat', date: '2026-12-06' });
  await db.tasks.update(occ.id, { templateId: 'tpl' });
  expect((await listUndecided('2026-12-07')).map((t) => t.title)).toEqual(['5th', '7th']);
});

test('postpone counts once and keeps the 3-priority rule', async () => {
  const t = await createTask({ title: 'Dossier', date: '2026-12-07', isPriority: true });
  for (const title of ['a', 'b', 'c']) {
    await createTask({ title, date: '2026-12-08', isPriority: true });
  }
  await postponeTask(t.id, '2026-12-07', '2026-12-07');
  expect(await get(t.id)).toMatchObject({
    date: '2026-12-08',
    isPriority: false,
    postponedCount: 1,
  });
});

test('rescheduling earlier does not count', async () => {
  const t = await createTask({ title: 'Dossier', date: '2026-12-10' });
  await rescheduleTask(t.id, '2026-12-09');
  expect(await get(t.id)).toMatchObject({ date: '2026-12-09', postponedCount: 0 });
  await rescheduleTask(t.id, null);
  expect(await get(t.id)).toMatchObject({ date: null, postponedCount: 1 });
  await rescheduleTask(t.id, '2026-12-12');
  expect((await get(t.id)).postponedCount).toBe(1);
});

test('validating twice keeps the first summary', async () => {
  await validateReview('2026-12-07', summary(50));
  await validateReview('2026-12-07', summary(90));
  const rows = await db.dayReviews.toArray();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ id: reviewId('2026-12-07'), date: '2026-12-07' });
  expect(rows[0].summary.percent).toBe(50);
  expect(await db.outbox.filter((e) => e.table === 'day_reviews').count()).toBe(1);
});

test('a review id depends on the user and the day', () => {
  localStorage.setItem('focus.lastUserId', 'u1');
  const a = reviewId('2026-12-07');
  expect(reviewId('2026-12-07')).toBe(a);
  expect(reviewId('2026-12-08')).not.toBe(a);
  localStorage.setItem('focus.lastUserId', 'u2');
  expect(reviewId('2026-12-07')).not.toBe(a);
  localStorage.removeItem('focus.lastUserId');
});

test('a deleted review can be validated again', async () => {
  await validateReview('2026-12-07', summary(50));
  const row = (await db.dayReviews.get(reviewId('2026-12-07')))!;
  await saveRow('day_reviews', { ...row, deletedAt: '2026-12-07T22:00:00Z' });
  await validateReview('2026-12-07', summary(70));
  const after = (await db.dayReviews.get(reviewId('2026-12-07')))!;
  expect(after.deletedAt).toBeNull();
  expect(after.summary.percent).toBe(70);
});

test('closing a day carries what is not finished and records the review as planned', async () => {
  const open = await createTask({ title: 'Courses', date: '2026-12-07' });
  const old = await createTask({ title: 'Vieille', date: '2026-12-05' });
  const done = await createTask({ title: 'Faite', date: '2026-12-07' });
  await toggleTask(done.id);
  const copy = await createTask({ title: 'Copie', date: '2026-12-07' });
  await db.tasks.update(copy.id, { templateId: 'tpl' });
  await closeDay('2026-12-07', summary(50), '2026-12-08');
  expect(await get(open.id)).toMatchObject({ date: '2026-12-08', postponedCount: 1 });
  expect(await get(old.id)).toMatchObject({ date: '2026-12-08', postponedCount: 1 });
  expect(await get(done.id)).toMatchObject({ date: '2026-12-07', postponedCount: 0 });
  expect(await get(copy.id)).toMatchObject({ date: '2026-12-07' });
  const rows = await db.dayReviews.toArray();
  expect(rows).toHaveLength(1);
  expect(rows[0].summary.percent).toBe(50);
  expect(rows[0].plannedAt).not.toBeNull();
});

test('closing a day already validated keeps its summary and marks it planned', async () => {
  await validateReview('2026-12-07', summary(40));
  await closeDay('2026-12-07', summary(90), '2026-12-08');
  const row = (await db.dayReviews.get(reviewId('2026-12-07')))!;
  expect(row.summary.percent).toBe(40);
  expect(row.plannedAt).not.toBeNull();
});
