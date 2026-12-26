/**
 * Turns the appointment form's state into the lines the plan card reads back.
 *
 * Pure on purpose: the card is the only thing on the screen that explains what
 * "weekly, Mon & Wed, 12 sessions" actually produces, so the wording is worth
 * unit-testing without React Native in the way.
 */

import type { RecurrenceEndType, RecurrenceFrequency } from '@/types';
import { formatTime12Hour, formatWeekdayList, formatWeekdayShortDate } from './formatters';
import { computeOccurrenceDates } from './recurrence';

export interface AppointmentPlanInput {
  patientName: string | null;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM */
  time: string;
  durationMinutes: number;
  frequency: RecurrenceFrequency;
  daysOfWeek: number[];
  endType: RecurrenceEndType | null;
  /** YYYY-MM-DD, only meaningful when endType is 'end_date' */
  endDate: string;
  /** Kept as the raw field value; an empty or half-typed count just means "not known yet". */
  occurrencesCount: string;
  /** Editing one occurrence: no series, so no rhythm and no counts. */
  isEditMode?: boolean;
}

export interface AppointmentPlan {
  /** "Mon & Wed · 10:00 AM" */
  headline: string;
  /** "Ravi Sharma · 45 min sessions" */
  detail: string;
  /** "12×", or null when the total isn't known (ongoing, or an incomplete form) */
  countBadge: string | null;
  /** "Starts Wed, 24 Dec", "Ends Wed, 4 Feb" … */
  chips: string[];
  /** What the submit button should say */
  actionLabel: string;
}

/** The dates a complete rule produces, or null while the form can't produce any. */
function resolveOccurrences(input: AppointmentPlanInput): string[] | null {
  const { date, frequency, daysOfWeek, endType, endDate, occurrencesCount } = input;

  // 'ongoing' has no last date by definition — computeOccurrenceDates would
  // answer with its 90-day window, which is not what the card means by "ends".
  if (!date || !endType || endType === 'ongoing') return null;

  const count = Number(occurrencesCount.trim());
  if (endType === 'occurrences' && (!occurrencesCount.trim() || isNaN(count) || count < 1)) return null;
  if (endType === 'end_date' && !endDate) return null;

  const dates = computeOccurrenceDates({
    start_date: date,
    frequency,
    days_of_week: frequency === 'weekly' || frequency === 'biweekly' ? daysOfWeek : null,
    end_type: endType,
    end_date: endType === 'end_date' ? endDate : null,
    occurrences_count: endType === 'occurrences' ? count : null,
  });

  return dates.length > 0 ? dates : null;
}

export function buildAppointmentPlan(
  input: AppointmentPlanInput,
  today: Date = new Date()
): AppointmentPlan {
  const { date, time, durationMinutes, frequency, daysOfWeek, endType, patientName } = input;
  const isSeries = !input.isEditMode && frequency !== 'one_off';

  const timeLabel = time ? formatTime12Hour(time) : 'No time yet';
  const dayList = formatWeekdayList(daysOfWeek);

  let rhythm: string;
  if (!isSeries) {
    rhythm = date ? formatWeekdayShortDate(date, today) : 'No date yet';
  } else if (frequency === 'daily') {
    rhythm = 'Every day';
  } else if (frequency === 'monthly') {
    rhythm = 'Every month';
  } else {
    rhythm = dayList || (frequency === 'weekly' ? 'Every week' : 'Every 2 weeks');
  }

  const lengthLabel = isSeries ? `${durationMinutes} min sessions` : `${durationMinutes} min`;

  const occurrences = isSeries ? resolveOccurrences(input) : null;
  const total = occurrences?.length ?? null;

  const chips: string[] = [];
  if (isSeries) {
    if (date) chips.push(`Starts ${formatWeekdayShortDate(date, today)}`);
    if (frequency === 'biweekly') chips.push('Every 2 weeks');
    if (endType === 'ongoing') {
      chips.push('No end date');
    } else if (occurrences) {
      chips.push(`Ends ${formatWeekdayShortDate(occurrences[occurrences.length - 1], today)}`);
    }
  }

  let actionLabel: string;
  if (input.isEditMode) {
    actionLabel = 'Save changes';
  } else if (!isSeries) {
    actionLabel = 'Create appointment';
  } else {
    actionLabel = total ? `Create ${total} appointments` : 'Create schedule';
  }

  return {
    headline: `${rhythm} · ${timeLabel}`,
    detail: patientName ? `${patientName} · ${lengthLabel}` : `Pick a patient · ${lengthLabel}`,
    countBadge: total ? `${total}×` : null,
    chips,
    actionLabel,
  };
}
