/**
 * Unit tests for src/lib/appointmentPlan.ts
 *
 * The plan card is the only thing on the New Appointment screen that tells the
 * doctor what a recurrence rule will actually create, so every line it shows is
 * pinned down here: the rhythm, the count, the last date, and what the submit
 * button promises.
 */

import { buildAppointmentPlan, type AppointmentPlanInput } from '@/lib/appointmentPlan';

// Wednesday, 23 Dec 2026 — the same "today" the whole file reads against.
const TODAY = new Date(2026, 11, 23);

const base: AppointmentPlanInput = {
  patientName: 'Ravi Sharma',
  date: '2026-12-23',
  time: '10:00',
  durationMinutes: 45,
  frequency: 'one_off',
  daysOfWeek: [],
  endType: null,
  endDate: '',
  occurrencesCount: '',
};

const plan = (overrides: Partial<AppointmentPlanInput> = {}) =>
  buildAppointmentPlan({ ...base, ...overrides }, TODAY);

describe('buildAppointmentPlan — one-off', () => {
  it('reads back the single date and time', () => {
    const result = plan();
    expect(result.headline).toBe('Wed, 23 Dec · 10:00 AM');
    expect(result.detail).toBe('Ravi Sharma · 45 min');
    expect(result.countBadge).toBeNull();
    expect(result.chips).toEqual([]);
    expect(result.actionLabel).toBe('Create appointment');
  });

  it('nudges for a patient when none is selected', () => {
    expect(plan({ patientName: null }).detail).toBe('Pick a patient · 45 min');
  });

  it('says so when there is no time yet', () => {
    expect(plan({ time: '' }).headline).toBe('Wed, 23 Dec · No time yet');
  });
});

describe('buildAppointmentPlan — weekly series', () => {
  const weekly: Partial<AppointmentPlanInput> = {
    frequency: 'weekly',
    daysOfWeek: [1, 3],
    endType: 'occurrences',
    occurrencesCount: '12',
  };

  it('reads the days as a sentence and counts the sessions', () => {
    const result = plan(weekly);
    expect(result.headline).toBe('Mon & Wed · 10:00 AM');
    expect(result.detail).toBe('Ravi Sharma · 45 min sessions');
    expect(result.countBadge).toBe('12×');
    expect(result.actionLabel).toBe('Create 12 appointments');
  });

  it('shows the real last date, not the count', () => {
    // 12 sessions on Mon & Wed from Wed 23 Dec land on Mon 1 Feb.
    expect(plan(weekly).chips).toEqual(['Starts Wed, 23 Dec', 'Ends Mon, 1 Feb 2027']);
  });

  it('joins three days with commas and an ampersand', () => {
    expect(plan({ ...weekly, daysOfWeek: [1, 3, 5] }).headline).toBe('Mon, Wed & Fri · 10:00 AM');
  });

  it('falls back to the plain rhythm while no day is picked', () => {
    expect(plan({ ...weekly, daysOfWeek: [] }).headline).toBe('Every week · 10:00 AM');
  });

  it('holds back the count until the number of sessions is usable', () => {
    const result = plan({ ...weekly, occurrencesCount: '' });
    expect(result.countBadge).toBeNull();
    expect(result.chips).toEqual(['Starts Wed, 23 Dec']);
    expect(result.actionLabel).toBe('Create schedule');
  });
});

describe('buildAppointmentPlan — other rhythms', () => {
  it('counts the occurrences an end date produces', () => {
    const result = plan({
      frequency: 'weekly',
      daysOfWeek: [3],
      endType: 'end_date',
      endDate: '2027-01-20',
    });
    // Wednesdays from 23 Dec to 20 Jan inclusive.
    expect(result.countBadge).toBe('5×');
    expect(result.chips).toEqual(['Starts Wed, 23 Dec', 'Ends Wed, 20 Jan 2027']);
  });

  it('never claims an end date for an ongoing series', () => {
    const result = plan({ frequency: 'daily', endType: 'ongoing' });
    expect(result.headline).toBe('Every day · 10:00 AM');
    expect(result.countBadge).toBeNull();
    expect(result.chips).toEqual(['Starts Wed, 23 Dec', 'No end date']);
    expect(result.actionLabel).toBe('Create schedule');
  });

  it('keeps the fortnightly rhythm out of the headline and in a chip', () => {
    const result = plan({
      frequency: 'biweekly',
      daysOfWeek: [1],
      endType: 'occurrences',
      occurrencesCount: '3',
    });
    expect(result.headline).toBe('Mon · 10:00 AM');
    // The start week's Monday is already past, so the Mondays are 4 Jan, 18 Jan, 1 Feb.
    expect(result.chips).toEqual(['Starts Wed, 23 Dec', 'Every 2 weeks', 'Ends Mon, 1 Feb 2027']);
  });

  it('labels a monthly series', () => {
    expect(plan({ frequency: 'monthly', endType: 'ongoing' }).headline).toBe('Every month · 10:00 AM');
  });
});

describe('buildAppointmentPlan — edit mode', () => {
  it('drops the series wording even when a frequency is set', () => {
    const result = plan({
      isEditMode: true,
      frequency: 'weekly',
      daysOfWeek: [1, 3],
      endType: 'occurrences',
      occurrencesCount: '12',
    });
    expect(result.headline).toBe('Wed, 23 Dec · 10:00 AM');
    expect(result.detail).toBe('Ravi Sharma · 45 min');
    expect(result.countBadge).toBeNull();
    expect(result.chips).toEqual([]);
    expect(result.actionLabel).toBe('Save changes');
  });
});
