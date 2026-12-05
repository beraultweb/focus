import { deadlineLevel, formatDeadline } from './deadline';
import { formatHour } from './format';

test('hours read the French way', () => {
  expect(formatHour('14:00')).toBe('14 h');
  expect(formatHour('09:30')).toBe('9 h 30');
});

test('deadline level follows the time left', () => {
  const at = '2026-12-05T13:00:00.000Z'; // 14 h in Paris
  const seen = (local: string) => deadlineLevel(at, new Date(local));
  expect(seen('2026-12-05T08:00:00')).toBe('calm');
  expect(seen('2026-12-05T11:30:00')).toBe('soon');
  expect(seen('2026-12-05T13:15:00')).toBe('now');
  expect(seen('2026-12-05T14:00:00')).toBe('late');
});

test('deadline labels', () => {
  expect(formatDeadline('2026-12-05T13:00:00.000Z', '2026-12-05')).toBe('avant 14 h');
  expect(formatDeadline('2026-12-06T08:30:00.000Z', '2026-12-05')).toBe('demain avant 9 h 30');
  expect(formatDeadline('2026-12-10T13:00:00.000Z', '2026-12-05')).toBe('jeu. avant 14 h');
  expect(formatDeadline('2026-12-12T13:00:00.000Z', '2026-12-05')).toBe('12 déc.');
});

test('deadline label and level use local time across DST', () => {
  // 28 March 2027: Paris moves from UTC+1 to UTC+2 at 2 h; 14 h local is 12 h UTC.
  const at = '2027-03-28T12:00:00.000Z';
  expect(deadlineLevel(at, new Date('2027-03-28T11:30:00'))).toBe('soon');
  expect(formatDeadline(at, '2027-03-28')).toBe('avant 14 h');
  expect(formatDeadline(at, '2027-03-27')).toBe('demain avant 14 h');
});
