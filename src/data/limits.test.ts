import { db } from './db';
import { createTask } from './tasks';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

test('a very long title is cut to the 500 characters the server accepts', async () => {
  const t = await createTask({ title: 'x'.repeat(600), date: null });
  expect(t.title).toHaveLength(500);
});
