import { formatDayParts, formatDayTitle, formatDuration } from './format';

test('formatDayTitle', () => {
  expect(formatDayTitle('2026-12-03')).toBe('Jeudi 3 décembre');
  expect(formatDayParts('2026-12-03')).toEqual({ weekday: 'Jeudi', dayMonth: '3 décembre' });
});

test('formatDuration', () => {
  expect(formatDuration(25)).toBe('25 min');
  expect(formatDuration(60)).toBe('1 h');
  expect(formatDuration(75)).toBe('1 h 15');
});
