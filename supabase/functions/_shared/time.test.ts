import { DEFAULT_SETTINGS, isQuiet } from './settings.ts';
import { addDays, formatHour, zonedDate, zonedInstant, zonedTime } from './time.ts';

test('zonedInstant and zonedTime round-trip in Paris and New York', () => {
  const paris = zonedInstant('2026-12-07', '13:30', 'Europe/Paris');
  expect(paris.toISOString()).toBe('2026-12-07T12:30:00.000Z');
  expect(zonedTime(paris, 'Europe/Paris')).toBe('13:30');
  const ny = zonedInstant('2026-12-07', '08:00', 'America/New_York');
  expect(ny.toISOString()).toBe('2026-12-07T13:00:00.000Z');
  expect(zonedTime(ny, 'America/New_York')).toBe('08:00');
  // Summer time in Paris is UTC+2.
  expect(zonedInstant('2027-07-01', '09:00', 'Europe/Paris').toISOString()).toBe(
    '2027-07-01T07:00:00.000Z',
  );
});

test('the spring-forward gap moves 02:30 to 03:30 on 2027-03-28 in Paris', () => {
  const at = zonedInstant('2027-03-28', '02:30', 'Europe/Paris');
  expect(zonedTime(at, 'Europe/Paris')).toBe('03:30');
  expect(zonedDate(at, 'Europe/Paris')).toBe('2027-03-28');
  // Autumn: 02:30 happens twice on 2027-10-31; the first one (still summer time) is kept.
  expect(zonedInstant('2027-10-31', '02:30', 'Europe/Paris').toISOString()).toBe(
    '2027-10-31T00:30:00.000Z',
  );
});

test('zonedDate gives the local day at 23:30 UTC', () => {
  const at = new Date('2026-12-06T23:30:00Z');
  expect(zonedDate(at, 'Europe/Paris')).toBe('2026-12-07');
  expect(zonedDate(at, 'America/New_York')).toBe('2026-12-06');
  expect(zonedTime(at, 'Europe/Paris')).toBe('00:30');
});

test('addDays and formatHour', () => {
  expect(addDays('2027-03-27', 1)).toBe('2027-03-28');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  expect(formatHour('09:30')).toBe('9 h 30');
  expect(formatHour('14:00')).toBe('14 h');
});

test('isQuiet handles 22:00 to 07:30 and 01:00 to 06:00', () => {
  const s = DEFAULT_SETTINGS;
  expect(isQuiet('22:00', s)).toBe(true);
  expect(isQuiet('23:59', s)).toBe(true);
  expect(isQuiet('03:00', s)).toBe(true);
  expect(isQuiet('07:29', s)).toBe(true);
  expect(isQuiet('07:30', s)).toBe(false);
  expect(isQuiet('21:59', s)).toBe(false);
  const night = { ...s, quietStart: '01:00', quietEnd: '06:00' };
  expect(isQuiet('23:00', night)).toBe(false);
  expect(isQuiet('01:00', night)).toBe(true);
  expect(isQuiet('06:00', night)).toBe(false);
});

test('settingsFromRow trims seconds and fills defaults', async () => {
  const { settingsFromRow } = await import('./settings.ts');
  expect(
    settingsFromRow({ timezone: 'America/New_York', insistence: 'kick', morning_time: '07:15:00' }),
  ).toEqual({
    ...DEFAULT_SETTINGS,
    timezone: 'America/New_York',
    insistence: 'kick',
    morningTime: '07:15',
  });
});
