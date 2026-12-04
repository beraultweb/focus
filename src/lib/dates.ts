const pad = (n: number) => String(n).padStart(2, '0');

/** The device's local calendar day as 'YYYY-MM-DD' (never UTC: 00:30 in Paris is already the new day). */
export function localDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Adds n calendar days to a 'YYYY-MM-DD' date. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return localDate(new Date(y, m - 1, d + n, 12));
}
