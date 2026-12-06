import 'fake-indexeddb/auto';
import { renderHook, waitFor } from '@testing-library/react';
import { DEFAULT_BLOCKED_SITES } from '../../supabase/functions/_shared/focus.ts';
import { DEFAULT_SETTINGS, settingsFromRow } from '../../supabase/functions/_shared/settings.ts';
import { applyRemote } from '../sync/apply';
import { db } from './db';
import { fakeDevice } from '../push/fakeDevice';
import { getSettings, settingsId, syncTimezone, updateSettings, useSettings } from './settings';

const USER = '00000000-0000-4000-8000-00000000000a';

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  localStorage.setItem('focus.lastUserId', USER);
  vi.restoreAllMocks();
});

test('settings default to 8 h, 13 h 30, 17 h 30, 18 h, 21 h, silence 22 h – 7 h 30, Normal', async () => {
  const { result } = renderHook(() => useSettings());
  expect(result.current).toEqual({
    timezone: 'Europe/Paris',
    insistence: 'normal',
    morningTime: '08:00',
    afternoonTime: '13:30',
    lateAfternoonTime: '17:30',
    prepTime: '18:00',
    reviewTime: '21:00',
    quietStart: '22:00',
    quietEnd: '07:30',
    blockedSites: [...DEFAULT_BLOCKED_SITES],
    iosShortcutName: 'Focus',
    customFocusMin: 40,
    customBreakMin: 8,
  });
  expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
});

test("the first change creates one row with the user's deterministic id", async () => {
  await updateSettings({ insistence: 'kick' });
  await updateSettings({ morningTime: '07:45' });
  const rows = await db.settings.toArray();
  expect(rows).toHaveLength(1);
  expect(rows[0].id).toBe(settingsId(USER));
  expect(settingsId(USER)).toBe(settingsId(USER));
  expect(rows[0]).toMatchObject({ insistence: 'kick', morningTime: '07:45' });
  expect(await db.outbox.filter((e) => e.table === 'settings').count()).toBe(2);
  const { result } = renderHook(() => useSettings());
  await waitFor(() => expect(result.current.insistence).toBe('kick'));
});

test('a settings row from the server replaces the local one', async () => {
  await updateSettings({ insistence: 'gentle' });
  await db.outbox.clear();
  await applyRemote('settings', [
    {
      id: settingsId(USER),
      user_id: USER,
      created_at: '2026-12-06T08:00:00Z',
      updated_at: '2099-01-01T00:00:00Z',
      client_updated_at: '2099-01-01T00:00:00Z',
      deleted_at: null,
      timezone: 'Europe/Paris',
      insistence: 'kick',
      morning_time: '07:00:00',
      afternoon_time: '13:30:00',
      late_afternoon_time: '17:30:00',
      prep_time: '18:00:00',
      review_time: '21:00:00',
      quiet_start: '22:00:00',
      quiet_end: '07:30:00',
    },
  ]);
  expect(await getSettings()).toMatchObject({ insistence: 'kick', morningTime: '07:00' });
});

test("syncTimezone writes the iPhone's zone when it changed", async () => {
  fakeDevice({ iphone: true, standalone: true });
  await syncTimezone();
  expect(await db.settings.count()).toBe(0); // the device is in Europe/Paris, like the default
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
    ...new Intl.DateTimeFormat().resolvedOptions(),
    timeZone: 'America/New_York',
  });
  await syncTimezone();
  expect((await getSettings()).timezone).toBe('America/New_York');
  await syncTimezone();
  expect(await db.outbox.filter((e) => e.table === 'settings').count()).toBe(1);
});

test('a computer never writes its time zone: reminders follow the iPhone', async () => {
  fakeDevice({ iphone: false, standalone: false });
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
    ...new Intl.DateTimeFormat().resolvedOptions(),
    timeZone: 'UTC',
  });
  await syncTimezone();
  expect(await db.settings.count()).toBe(0);
});

test('focus settings come from the row', () => {
  expect(
    settingsFromRow({
      blocked_sites: ['youtube.com'],
      ios_shortcut_name: 'Travail',
      custom_focus_min: 35,
      custom_break_min: 0,
    }),
  ).toMatchObject({
    blockedSites: ['youtube.com'],
    iosShortcutName: 'Travail',
    customFocusMin: 35,
    customBreakMin: 0,
  });
});

test('missing focus columns fall back to the defaults', () => {
  expect(settingsFromRow({ blocked_sites: 'nope', custom_focus_min: '40' })).toMatchObject({
    blockedSites: [...DEFAULT_BLOCKED_SITES],
    iosShortcutName: 'Focus',
    customFocusMin: 40,
    customBreakMin: 8,
  });
});

test('a row saved before the focus settings existed gets the focus defaults', async () => {
  await updateSettings({ insistence: 'kick' });
  const row = (await db.settings.toArray())[0] as unknown as Record<string, unknown>;
  for (const k of ['blockedSites', 'iosShortcutName', 'customFocusMin', 'customBreakMin']) {
    delete row[k];
  }
  await db.settings.put(row as never);
  expect(await getSettings()).toMatchObject({
    insistence: 'kick',
    blockedSites: [...DEFAULT_BLOCKED_SITES],
    iosShortcutName: 'Focus',
    customFocusMin: 40,
    customBreakMin: 8,
  });
});
