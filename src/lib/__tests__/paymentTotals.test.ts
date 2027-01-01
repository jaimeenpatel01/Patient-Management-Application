import {
  collectedAmount,
  currentMonthKey,
  outstandingAmount,
  paymentMoneyDate,
  summarisePayments,
} from '@/lib/paymentTotals';
import type { Payment } from '@/types';

const make = (overrides: Partial<Payment> = {}): Payment => ({
  id: 'payment-1',
  doctor_id: 'doctor-1',
  patient_id: 'patient-1',
  attendance_id: null,
  amount: 1000,
  amount_paid: 1000,
  payment_type: 'consultation',
  payment_method: 'cash',
  status: 'paid',
  payment_date: '2027-01-10',
  notes: null,
  created_at: '2027-01-10T10:00:00Z',
  updated_at: '2027-01-10T10:00:00Z',
  ...overrides,
});

describe('collectedAmount / outstandingAmount', () => {
  it('splits a partial payment between collected and owed', () => {
    const partial = make({ status: 'partially_paid', amount: 1000, amount_paid: 500 });
    expect(collectedAmount(partial)).toBe(500);
    expect(outstandingAmount(partial)).toBe(500);
  });

  it('counts a fully paid record as collected with nothing owed', () => {
    expect(collectedAmount(make())).toBe(1000);
    expect(outstandingAmount(make())).toBe(0);
  });

  it('counts a pending record as owed with nothing collected', () => {
    const pending = make({ status: 'pending', amount_paid: 0 });
    expect(collectedAmount(pending)).toBe(0);
    expect(outstandingAmount(pending)).toBe(1000);
  });

  it('treats a missing amount_paid as zero rather than NaN', () => {
    // Cached rows written before migration 020 have no amount_paid.
    const legacy = make({ amount_paid: undefined as unknown as number });
    expect(collectedAmount(legacy)).toBe(0);
    expect(outstandingAmount(legacy)).toBe(1000);
  });
});

describe('paymentMoneyDate', () => {
  it('uses payment_date when present', () => {
    expect(paymentMoneyDate(make({ payment_date: '2026-12-31' }))).toBe('2026-12-31');
  });

  it('falls back to the created_at date when payment_date is null', () => {
    const row = make({ payment_date: null, created_at: '2026-11-04T18:30:00Z' });
    expect(paymentMoneyDate(row)).toBe('2026-11-04');
  });
});

describe('summarisePayments', () => {
  it('sums a mixed ledger the way the SQL does', () => {
    const totals = summarisePayments(
      [
        make({ amount: 1000, amount_paid: 1000 }),
        make({ status: 'partially_paid', amount: 1000, amount_paid: 500 }),
        make({ status: 'pending', amount: 800, amount_paid: 0 }),
      ],
      '2027-01',
    );

    expect(totals.totalPaid).toBe(1500);
    expect(totals.totalPending).toBe(1300);
    expect(totals.thisMonthPaid).toBe(1500);
  });

  it('keeps earnings + outstanding equal to the total billed', () => {
    const ledger = [
      make({ amount: 1200, amount_paid: 1200 }),
      make({ status: 'partially_paid', amount: 900, amount_paid: 250 }),
      make({ status: 'pending', amount: 400, amount_paid: 0 }),
    ];
    const totals = summarisePayments(ledger, '2027-01');
    const billed = ledger.reduce((sum, p) => sum + p.amount, 0);

    expect(totals.totalPaid + totals.totalPending).toBe(billed);
  });

  it('counts only the requested month, and never more than the lifetime total', () => {
    const totals = summarisePayments(
      [
        make({ payment_date: '2027-01-05', amount_paid: 1000 }),
        make({ payment_date: '2026-12-28', amount_paid: 700 }),
        make({ payment_date: '2026-01-05', amount_paid: 300 }), // same month, previous year
      ],
      '2027-01',
    );

    expect(totals.thisMonthPaid).toBe(1000);
    expect(totals.totalPaid).toBe(2000);
    expect(totals.thisMonthPaid).toBeLessThanOrEqual(totals.totalPaid);
  });

  it('counts the collected part of a partial payment toward the month', () => {
    const totals = summarisePayments(
      [make({ status: 'partially_paid', payment_date: '2027-01-09', amount: 1000, amount_paid: 500 })],
      '2027-01',
    );
    expect(totals.thisMonthPaid).toBe(500);
  });

  it('places a row with no payment_date in its created_at month', () => {
    const totals = summarisePayments(
      [make({ payment_date: null, created_at: '2027-01-02T04:00:00Z', amount_paid: 400 })],
      '2027-01',
    );
    expect(totals.thisMonthPaid).toBe(400);
  });

  it('returns zeroes for an empty ledger', () => {
    expect(summarisePayments([], '2027-01')).toEqual({
      totalPaid: 0,
      totalPending: 0,
      thisMonthPaid: 0,
    });
  });
});

describe('currentMonthKey', () => {
  it('pads single-digit months', () => {
    expect(currentMonthKey(new Date(2027, 0, 15))).toBe('2027-01');
    expect(currentMonthKey(new Date(2027, 11, 1))).toBe('2027-12');
  });
});
