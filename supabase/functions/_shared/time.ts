// Wall-clock time in a given time zone, without any library. Shared by the app and the Edge
// Functions: the functions run in UTC, while reminders follow the user's settings.timezone.

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(tz, f);
  }
  return f;
}

interface Parts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function partsOf(at: Date, tz: string): Parts {
  const p: Record<string, number> = {};
  for (const { type, value } of formatter(tz).formatToParts(at)) {
    if (type !== 'literal') p[type] = Number(value);
  }
  return p as unknown as Parts;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The local day of an instant, 'YYYY-MM-DD'. */
export function zonedDate(at: Date, tz: string): string {
  const p = partsOf(at, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** The local time of an instant, 'HH:MM'. */
export function zonedTime(at: Date, tz: string): string {
  const p = partsOf(at, tz);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Milliseconds the zone is ahead of UTC at this instant. */
function offsetAt(ms: number, tz: string): number {
  const whole = Math.floor(ms / 1000) * 1000;
  const p = partsOf(new Date(whole), tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - whole;
}

/**
 * The instant at which the wall clock of `tz` shows `hhmm` on `date`. A time skipped by the
 * spring change (02:30 in Paris) moves forward by the gap (03:30); a time that happens twice
 * in autumn takes its first occurrence.
 */
export function zonedInstant(date: string, hhmm: string, tz: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi);
  const before = offsetAt(wall - 86_400_000, tz);
  const after = offsetAt(wall + 86_400_000, tz);
  const shows = (ms: number) =>
    zonedDate(new Date(ms), tz) === date && zonedTime(new Date(ms), tz) === hhmm;
  const valid = [wall - before, wall - after].filter(shows);
  return new Date(valid.length ? Math.min(...valid) : wall - before);
}

/** Adds n calendar days to 'YYYY-MM-DD'. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** '14:00' → '14 h', '09:30' → '9 h 30' */
export function formatHour(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

/** Whole calendar days from one 'YYYY-MM-DD' to another (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const utc = (d: string) => {
    const [y, m, day] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** 40 → '40 min', 75 → '1 h 15', 120 → '2 h' (same words as the app's formatDuration). */
export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}
