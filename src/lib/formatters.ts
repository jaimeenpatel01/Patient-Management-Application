/**
 * Shared formatting utilities.
 * Extracted from duplicated code across the app.
 */

import type { RecurrenceFrequency } from '@/types';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Human-readable summary of a recurrence rule, e.g. "Weekly on Mon, Wed, Fri". */
export function formatRecurrenceSummary(
  frequency: RecurrenceFrequency,
  daysOfWeek?: number[] | null
): string {
  switch (frequency) {
    case 'one_off':
      return 'One-time';
    case 'daily':
      return 'Daily';
    case 'monthly':
      return 'Monthly';
    case 'weekly':
    case 'biweekly': {
      const label = frequency === 'weekly' ? 'Weekly' : 'Biweekly';
      const days = (daysOfWeek ?? []).slice().sort((a, b) => a - b).map((d) => WEEKDAY_LABELS[d]);
      return days.length ? `${label} on ${days.join(', ')}` : label;
    }
  }
}

/**
 * Formats a Date as YYYY-MM-DD using local calendar fields (not UTC), so a date
 * picked via a native date picker matches the date the user actually selected
 * regardless of timezone offset. `date.toISOString().split('T')[0]` is wrong for
 * this — it shifts to UTC first, which rolls the date back a day in timezones
 * ahead of UTC (e.g. IST).
 */
export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Groups a list of items by a date string field, returning sorted SectionList sections.
 * @param items Array of objects with a date field
 * @param getDate Function to extract the date string (YYYY-MM-DD) from an item
 * @returns Sections sorted newest-first, each carrying the raw `date` key as
 *          well as a `title` formatted as DD/MM/YYYY. A header that needs to
 *          say more than the plain date — "TODAY", a weekday — reformats the
 *          key rather than parsing the title back.
 */
export function groupItemsByDate<T>(
  items: T[],
  getDate: (item: T) => string | null | undefined,
  order: 'asc' | 'desc' = 'desc'
): { title: string; date: string; data: T[] }[] {
  const grouped = items.reduce((acc, item) => {
    const date = getDate(item) || 'Unknown Date';
    if (!acc[date]) acc[date] = [];
    acc[date].push(item);
    return acc;
  }, {} as Record<string, T[]>);

  return Object.keys(grouped)
    .sort((a, b) => (order === 'asc' ? (a < b ? -1 : 1) : (a < b ? 1 : -1)))
    .map(date => {
      let formattedDate = date;
      if (date !== 'Unknown Date') {
        const parts = date.split('-');
        if (parts.length === 3) {
          formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
      }
      return { title: formattedDate, date, data: grouped[date] };
    });
}

/** Convert 24h time string "HH:MM" to 12h format "hh:MM AM/PM" */
export function formatTime12Hour(val: string): string {
  const [h, m] = val.split(':');
  if (!h || !m) return val;
  let hour = parseInt(h, 10);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12;
  hour = hour ? hour : 12;
  return `${String(hour).padStart(2, '0')}:${m} ${ampm}`;
}

/**
 * Splits "HH:MM" into the two pieces the attendance timeline stacks on its
 * rail: the clock reading and the meridiem below it. Unlike
 * `formatTime12Hour`, the hour is not zero-padded — the rail is right-aligned,
 * so a leading zero only adds noise.
 */
export function formatTimeParts(val: string): { time: string; period: string } {
  const [h, m] = val.split(':');
  const hour24 = parseInt(h, 10);
  if (!h || !m || Number.isNaN(hour24)) return { time: val, period: '' };

  const period = hour24 >= 12 ? 'PM' : 'AM';
  return { time: `${hour24 % 12 || 12}:${m}`, period };
}

const WEEKDAY_NAMES = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];

/**
 * The pair a day header shows above a group of visits: how recent the day is,
 * and the date itself. Today and yesterday are named, because that is how a
 * doctor refers to them; any older day leads with its weekday.
 *
 * The difference is measured between the two local midnights and rounded, so a
 * DST change — a 23- or 25-hour day — still counts as one day apart.
 */
export function formatDayHeading(
  val: string,
  today: Date = new Date()
): { label: string; detail: string } {
  const [y, m, d] = val.split('-').map(Number);
  if (!y || !m || !d) return { label: val, detail: '' };

  const day = new Date(y, m - 1, d);
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const daysApart = Math.round((midnight.getTime() - day.getTime()) / 86_400_000);

  if (daysApart === 0) return { label: 'TODAY', detail: formatWeekdayShortDate(val, today) };
  if (daysApart === 1) return { label: 'YESTERDAY', detail: formatWeekdayShortDate(val, today) };
  return { label: WEEKDAY_NAMES[day.getDay()].toUpperCase(), detail: formatShortDate(val, today) };
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Convert "YYYY-MM-DD" to "23 Dec", adding the year only when it is not the
 * current one — the date tiles are narrow, but a date in another year must
 * never read as this year.
 */
export function formatShortDate(val: string, today: Date = new Date()): string {
  const [y, m, d] = val.split('-');
  const month = SHORT_MONTHS[parseInt(m, 10) - 1];
  if (!y || !month || !d) return val;

  const day = parseInt(d, 10);
  return parseInt(y, 10) === today.getFullYear() ? `${day} ${month}` : `${day} ${month} ${y}`;
}

/**
 * Joins weekday numbers into a reading line: "Mon", "Mon & Wed", "Mon, Wed & Fri".
 * The ampersand before the last day is what makes the plan card read as a
 * sentence rather than a list.
 */
export function formatWeekdayList(days: number[]): string {
  const labels = days
    .slice()
    .sort((a, b) => a - b)
    .map((d) => WEEKDAY_LABELS[d])
    .filter(Boolean);

  if (labels.length === 0) return '';
  if (labels.length === 1) return labels[0];
  return `${labels.slice(0, -1).join(', ')} & ${labels[labels.length - 1]}`;
}

/**
 * Convert "YYYY-MM-DD" to "Wed, 23 Dec" — the weekday matters when a recurring
 * schedule is being read back, and `formatShortDate` keeps the year rule.
 */
export function formatWeekdayShortDate(val: string, today: Date = new Date()): string {
  const [y, m, d] = val.split('-').map(Number);
  if (!y || !m || !d) return val;

  const weekday = WEEKDAY_LABELS[new Date(y, m - 1, d).getDay()];
  return `${weekday}, ${formatShortDate(val, today)}`;
}

/** Get up to 2-letter initials from a full name */
export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

/** Format a doctor's display name, prefixing "Dr." if not already present */
export function getDoctorDisplayName(fullName: string | null, email: string | undefined): string {
  let displayName = fullName || email?.split('@')[0] || 'Doctor';
  const lowerName = displayName.toLowerCase();
  if (!lowerName.startsWith('dr.') && !lowerName.startsWith('dr ')) {
    displayName = `Dr. ${displayName}`;
  }
  return displayName;
}
