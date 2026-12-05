import 'fake-indexeddb/auto';
import { renderHook, waitFor } from '@testing-library/react';
import { db } from './db';
import {
  createHabit,
  createRoutine,
  deleteRoutine,
  moveRoutine,
  toggleHabitLog,
  useDayHabits,
} from './habits';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

test('toggleHabitLog uses one id per habit and day', async () => {
  const h = await createHabit({ name: 'Méditer' });
  await toggleHabitLog(h.id, '2026-12-07');
  await toggleHabitLog(h.id, '2026-12-07');
  let logs = await db.habitLogs.toArray();
  expect(logs).toHaveLength(1);
  expect(logs[0].deletedAt).not.toBeNull();
  await toggleHabitLog(h.id, '2026-12-07');
  logs = await db.habitLogs.toArray();
  expect(logs).toHaveLength(1);
  expect(logs[0]).toMatchObject({ habitId: h.id, date: '2026-12-07', deletedAt: null });
  const other = await createHabit({ name: 'Lire' });
  await toggleHabitLog(other.id, '2026-12-07');
  expect(await db.habitLogs.count()).toBe(2);
  expect(await db.outbox.filter((e) => e.table === 'habit_logs').count()).toBeGreaterThan(0);
});

test('day habits are grouped by routine in order', async () => {
  const evening = await createRoutine('Soir');
  const morning = await createRoutine('Matin');
  await moveRoutine(morning.id, -1);
  await createHabit({ name: 'Lire', routineId: evening.id });
  await createHabit({ name: 'Étirements', routineId: morning.id });
  await createHabit({ name: 'Boire de l’eau' });
  // Monday only: not on Tuesday 2026-12-08.
  await createHabit({ name: 'Sport', days: [1], routineId: morning.id });
  const done = await createHabit({ name: 'Méditer', routineId: morning.id });
  await toggleHabitLog(done.id, '2026-12-08');

  const { result } = renderHook(() => useDayHabits('2026-12-08'));
  await waitFor(() => expect(result.current).toBeDefined());
  const groups = result.current!;
  expect(groups.map((g) => g.routine?.name ?? null)).toEqual(['Matin', 'Soir', null]);
  expect(groups[0].habits.map((h) => h.habit.name)).toEqual(['Étirements', 'Méditer']);
  expect(groups[0].habits[1]).toMatchObject({ done: true, streak: 1 });
  expect(groups[0].habits[1].week).toHaveLength(7);
  expect(groups[0].habits[1].week[6]).toBe(true);
  expect(groups[2].habits[0].habit.name).toBe('Boire de l’eau');
});

test('deleting a routine keeps its habits', async () => {
  const r = await createRoutine('Matin');
  const h = await createHabit({ name: 'Étirements', routineId: r.id });
  await deleteRoutine(r.id);
  expect((await db.routines.get(r.id))?.deletedAt).not.toBeNull();
  expect(await db.habits.get(h.id)).toMatchObject({ routineId: null, deletedAt: null });
});

test('habit and routine names are cut at 100 characters, like the server', async () => {
  const long = 'x'.repeat(150);
  expect((await createHabit({ name: long })).name).toHaveLength(100);
  expect((await createRoutine(long)).name).toHaveLength(100);
});
