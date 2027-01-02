/**
 * The money rules, in one place.
 *
 * These mirror `revenue_statistics` in migration 020 exactly, and the offline
 * mirrors of the payment and dashboard services both use them — so the totals
 * cannot change the moment the doctor loses signal, and the two screens cannot
 * drift apart the way they did when the dashboard used a rolling 30-day window
 * and the payments screen used the calendar month.
 *
 *   earnings    = SUM(amount_paid)
 *   outstanding = SUM(amount - amount_paid)
 *
 * so earnings + outstanding = total billed, and the month figure is always a
 * subset of the lifetime one.
 */

import type { Payment } from '@/types';

type MoneyFields = Pick<Payment, 'amount' | 'amount_paid' | 'payment_date' | 'created_at'>;

/** What the doctor has actually collected on this record. */
export function collectedAmount(payment: Pick<Payment, 'amount_paid'>): number {
  return payment.amount_paid ?? 0;
}

/** What is still owed on this record. */
export function outstandingAmount(payment: Pick<Payment, 'amount' | 'amount_paid'>): number {
  return payment.amount - collectedAmount(payment);
}

/**
 * The date money is counted against, as `YYYY-MM-DD`.
 *
 * `COALESCE(payment_date, created_at)`, matching the SQL. The app always writes
 * a `payment_date`, so the fallback only catches rows created outside it — but
 * without it such a row would count in the lifetime total while missing from
 * every month, breaking the subset guarantee. `created_at` is a UTC timestamp
 * and the SQL reads it as a UTC date, so slicing the ISO string agrees with it.
 */
export function paymentMoneyDate(payment: Pick<Payment, 'payment_date' | 'created_at'>): string {
  return (payment.payment_date ?? payment.created_at).slice(0, 10);
}

export interface PaymentTotals {
  /** Lifetime collected. */
  totalPaid: number;
  /** Lifetime owed. */
  totalPending: number;
  /** Collected within `monthKey`. */
  thisMonthPaid: number;
}

/**
 * @param monthKey the calendar month to report, as `YYYY-MM`.
 */
export function summarisePayments(payments: MoneyFields[], monthKey: string): PaymentTotals {
  const totals: PaymentTotals = { totalPaid: 0, totalPending: 0, thisMonthPaid: 0 };

  for (const payment of payments) {
    const collected = collectedAmount(payment);
    totals.totalPaid += collected;
    totals.totalPending += outstandingAmount(payment);

    if (collected > 0 && paymentMoneyDate(payment).startsWith(monthKey)) {
      totals.thisMonthPaid += collected;
    }
  }

  return totals;
}

/** The current calendar month as `YYYY-MM`, in the device's local time. */
export function currentMonthKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
