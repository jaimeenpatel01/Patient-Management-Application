/**
 * appointmentWindow.ts
 *
 * Which slice of the appointment calendar a view is asking for.
 *
 * The Appointments tab is split into two segments rather than one endless
 * ascending list: "Upcoming" opens on today and runs forward, "Past" runs
 * backwards from yesterday and stops at the retention horizon. Keeping the
 * date maths here means it can be unit-tested without React Native, and that
 * the screen, the offline cache and the sync warm-up all agree on where today
 * cuts the list and how far back history goes.
 */

import { toLocalDateString } from './formatters';

export type AppointmentSegment = 'upcoming' | 'past';

/**
 * How far back appointment history is kept and shown. Anything older is
 * dropped, so the Past segment and the offline cache both stop here.
 */
export const HISTORY_MONTHS = 2;

export interface AppointmentWindow {
  /** Inclusive lower bound, YYYY-MM-DD. */
  fromDate?: string;
  /** Inclusive upper bound, YYYY-MM-DD. */
  toDate?: string;
  /** Day ordering. Times always read ascending within a day. */
  direction: 'asc' | 'desc';
}

/** Shifts a date by whole days, staying in local time. */
export function addDays(date: Date, days: number): Date {
  const shifted = new Date(date);
  shifted.setDate(shifted.getDate() + days);
  return shifted;
}

/**
 * Shifts a date by whole months, clamping to the last day of the target month
 * so 31 March less one month is 28 February, not 3 March as a bare setMonth
 * would give.
 */
export function addMonths(date: Date, months: number): Date {
  const day = date.getDate();
  const shifted = new Date(date);
  shifted.setDate(1);
  shifted.setMonth(shifted.getMonth() + months);
  const lastDayOfMonth = new Date(shifted.getFullYear(), shifted.getMonth() + 1, 0).getDate();
  shifted.setDate(Math.min(day, lastDayOfMonth));
  return shifted;
}

/** The oldest date still kept, inclusive. */
export function historyStart(today: Date): string {
  return toLocalDateString(addMonths(today, -HISTORY_MONTHS));
}

/**
 * The date range a segment covers, relative to `today`.
 *
 * "Upcoming" includes all of today, so a 9am slot is still actionable at 2pm.
 * "Past" therefore stops at yesterday, reads newest day first, and reaches
 * back only as far as the retention horizon.
 */
export function segmentDateRange(segment: AppointmentSegment, today: Date): AppointmentWindow {
  if (segment === 'past') {
    return {
      fromDate: historyStart(today),
      toDate: toLocalDateString(addDays(today, -1)),
      direction: 'desc',
    };
  }
  return { fromDate: toLocalDateString(today), direction: 'asc' };
}

/**
 * The first date the offline cache is warmed from. It matches the retention
 * horizon, so the Past segment reads the same offline as it does online.
 */
export function cacheWindowStart(today: Date): string {
  return historyStart(today);
}
