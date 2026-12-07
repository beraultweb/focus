import 'fake-indexeddb/auto';
import { db } from './db';
import { postponeTask, rescheduleTask, reviewId, validateReview } from './reviews';
import { createTask, listUndecided } from './tasks';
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
