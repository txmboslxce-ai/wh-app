const DAY = 86400000;

export function todayISO(): string {
  const d = new Date();
  return toISO(d);
}
export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function parse(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(iso: string, n: number): string {
  return toISO(new Date(parse(iso).getTime() + n * DAY));
}
export function addWorkingDays(iso: string, n: number): string {
  let d = parse(iso);
  while (n > 0) {
    d = new Date(d.getTime() + DAY);
    if (d.getDay() !== 0 && d.getDay() !== 6) n--;
  }
  return toISO(d);
}
/** "Thu 10 Dec" */
export function fmtDay(iso: string | null | undefined): string {
  if (!iso) return '';
  return parse(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
/** "10 Dec" */
export function fmtShort(iso: string | null | undefined): string {
  if (!iso) return '';
  return parse(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
export function fmtMonth(iso: string): string {
  return parse(iso).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}
export function daysAgo(iso: string | null | undefined): string {
  if (!iso) return '';
  const n = Math.round((parse(todayISO()).getTime() - parse(iso).getTime()) / DAY);
  if (n <= 0) return 'today';
  if (n === 1) return 'yesterday';
  return `${n} days ago`;
}
export function isOverdue(iso: string | null | undefined): boolean {
  return !!iso && iso < todayISO();
}
export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
}
