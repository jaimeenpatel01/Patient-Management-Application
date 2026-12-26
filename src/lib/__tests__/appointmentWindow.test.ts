/**
 * Unit tests for src/lib/appointmentWindow.ts
 *
 * The cut between "Upcoming" and "Past" is what stops the Appointments tab
 * opening on appointments from weeks ago, so the boundary — today itself,
 * month ends, leap days — is pinned down here.
 */

import {
  HISTORY_MONTHS,
  addDays,
  addMonths,
  cacheWindowStart,
  historyStart,
  segmentDateRange,
} from '@/lib/appointmentWindow';

// Wednesday, 23 Dec 2026.
const TODAY = new Date(2026, 11, 23);

describe('addDays', () => {
  it('shifts forward and backward within a month', () => {
    expect(addDays(TODAY, 1).getDate()).toBe(24);
    expect(addDays(TODAY, -1).getDate()).toBe(22);
  });

  it('crosses a year boundary', () => {
    const next = addDays(TODAY, 9);
    expect(next.getFullYear()).toBe(2027);
    expect(next.getMonth()).toBe(0);
    expect(next.getDate()).toBe(1);
  });

  it('does not mutate the date it is given', () => {
    addDays(TODAY, 30);
    expect(TODAY.getDate()).toBe(23);
  });
});

describe('addMonths', () => {
  it('steps back whole months', () => {
    expect(addMonths(TODAY, -2).getMonth()).toBe(9);
    expect(addMonths(TODAY, -2).getDate()).toBe(23);
  });

  it('crosses a year boundary', () => {
    const back = addMonths(new Date(2027, 0, 15), -2);
    expect(back.getFullYear()).toBe(2026);
    expect(back.getMonth()).toBe(10);
  });

  it('clamps to the last day when the target month is shorter', () => {
    // 31 Dec less two months is 31 October, but 31 April does not exist.
    expect(addMonths(new Date(2026, 11, 31), -2).getMonth()).toBe(9);
    expect(addMonths(new Date(2027, 3, 30), -2).getDate()).toBe(28);
    expect(addMonths(new Date(2028, 3, 30), -2).getDate()).toBe(29);
  });

  it('does not mutate the date it is given', () => {
    addMonths(TODAY, -2);
    expect(TODAY.getDate()).toBe(23);
  });
});

describe('historyStart', () => {
  it('reaches back exactly the retention window', () => {
    expect(HISTORY_MONTHS).toBe(2);
    expect(historyStart(TODAY)).toBe('2026-10-23');
  });
});

describe('segmentDateRange', () => {
  it('starts the upcoming segment at today, ascending', () => {
    expect(segmentDateRange('upcoming', TODAY)).toEqual({
      fromDate: '2026-12-23',
      direction: 'asc',
    });
  });

  it('runs the past segment from the retention horizon to yesterday, descending', () => {
    expect(segmentDateRange('past', TODAY)).toEqual({
      fromDate: '2026-10-23',
      toDate: '2026-12-22',
      direction: 'desc',
    });
  });

  it('does not reach past the retention horizon', () => {
    expect(segmentDateRange('past', TODAY).fromDate).toBe(historyStart(TODAY));
  });

  it('leaves today out of the past segment, so the two never overlap', () => {
    const upcoming = segmentDateRange('upcoming', TODAY);
    const past = segmentDateRange('past', TODAY);
    expect(past.toDate! < upcoming.fromDate!).toBe(true);
  });

  it('steps back over a month boundary', () => {
    expect(segmentDateRange('past', new Date(2027, 2, 1)).toDate).toBe('2027-02-28');
  });

  it('steps back onto a leap day', () => {
    expect(segmentDateRange('past', new Date(2028, 2, 1)).toDate).toBe('2028-02-29');
  });
});

describe('cacheWindowStart', () => {
  it('matches the retention horizon, so past reads the same offline as online', () => {
    expect(cacheWindowStart(TODAY)).toBe(historyStart(TODAY));
    expect(cacheWindowStart(TODAY)).toBe(segmentDateRange('past', TODAY).fromDate);
  });
});
