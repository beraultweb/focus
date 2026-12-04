import { addDays, localDate } from './dates';

// vite.config.ts sets TZ=Europe/Paris for the whole test run.
test('localDate uses local time, not UTC', () => {
  expect(localDate(new Date('2026-12-03T23:30:00Z'))).toBe('2026-12-04');
  expect(localDate(new Date('2026-12-03T22:59:00Z'))).toBe('2026-12-03');
});

test('addDays crosses months and DST', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
  expect(addDays('2026-12-03', -3)).toBe('2026-11-30');
});
