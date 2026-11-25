/** Time formatting in the viewer's local time zone. */

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dayTimeFmt = new Intl.DateTimeFormat(undefined, {
  weekday: 'short', hour: 'numeric', minute: '2-digit',
});
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });

export function formatDuration(seconds: number): string {
  const totalMin = Math.round(seconds / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

function sameDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}

/** "2:40 PM" today, otherwise "Thu 2:40 PM". */
export function formatClock(iso: string | Date, now: Date = new Date()): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return sameDay(d, now) ? timeFmt.format(d) : dayTimeFmt.format(d);
}

/** Slider label: "Now", "Today 3 PM", "Tomorrow 6 AM", "Thu 9 PM". */
export function formatSliderTime(d: Date, now: Date = new Date()): string {
  // Hour + minutes reads unambiguously on both 12- and 24-hour locales ("Fri 10:00", "Fri 10:00 AM").
  const hour = timeFmt.format(d);
  if (sameDay(d, now)) return `Today ${hour}`;
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (sameDay(d, tomorrow)) return `Tomorrow ${hour}`;
  return `${dayFmt.format(d)} ${hour}`;
}

/** Value for <input type="datetime-local"> in local time. */
export function toLocalInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Next quarter hour from now, the default departure. */
export function nextQuarterHour(now: Date = new Date()): Date {
  const d = new Date(now);
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil((d.getMinutes() + 1) / 15) * 15);
  return d;
}
