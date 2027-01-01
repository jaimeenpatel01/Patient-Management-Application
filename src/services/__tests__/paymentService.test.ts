/**
 * Unit tests for src/services/paymentService.ts
 *
 * Tests cover:
 *   getPayments            — auth guard, pagination, status/date filters, DB error
 *   getPaymentsByPatientId — auth guard, happy path, DB error
 *   getRevenueStatistics   — auth guard, aggregation logic (paid/pending/thisMonth), DB error
 *   createPayment          — auth guard, injects doctor_id, DB error
 *   updatePaymentStatus    — auth guard, status transition, DB error
 *   updatePayment          — auth guard, partial update, DB error
 *   deletePayment          — auth guard, hard-delete, DB error
 *
 * getRevenueStatistics has the most non-trivial logic — it aggregates rows
 * client-side, so we test the arithmetic carefully.
 */

// ── Module-level mock ─────────────────────────────────────────────────────────

import { mockQueryResult, mockGetUser, supabase } from './__mocks__/supabase';

jest.mock('@/lib/supabase', () => {
  const mock = require('./__mocks__/supabase');
  return { supabase: mock.supabase };
});

import {
  getPayments,
  getPaymentsByPatientId,
  getRevenueStatistics,
  createPayment,
  updatePaymentStatus,
  updatePayment,
  deletePayment,
} from '@/services/paymentService';

import type { Payment, PaymentStatus } from '@/types';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const DOCTOR_ID = 'doctor-uuid-001';

const makePayment = (overrides: Partial<Payment> = {}): Payment => ({
  id: 'payment-uuid-001',
  doctor_id: DOCTOR_ID,
  patient_id: 'patient-uuid-001',
  attendance_id: null,
  amount: 500,
  amount_paid: 500,
  payment_type: 'consultation',
  payment_method: 'cash',
  status: 'paid',
  payment_date: '2024-06-15',
  notes: null,
  created_at: '2024-06-15T10:00:00Z',
  updated_at: '2024-06-15T10:00:00Z',
  ...overrides,
});

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockGetUser({ id: DOCTOR_ID });
  mockQueryResult({ data: null, error: null });
});

// ─────────────────────────────────────────────────────────────────────────────
// getPayments
// ─────────────────────────────────────────────────────────────────────────────

describe('getPayments', () => {
  it('should return empty array with auth error when user is not authenticated', async () => {
    mockGetUser(null);
    const result = await getPayments();
    expect(result).toEqual({ data: [], error: 'Not authenticated' });
  });

  it('should return payments list on success', async () => {
    const payments = [makePayment(), makePayment({ id: 'payment-uuid-002', amount: 1000 })];
    mockQueryResult({ data: payments, error: null });
    const result = await getPayments();
    expect(result.error).toBeNull();
    expect(result.data).toHaveLength(2);
  });

  it('should return empty array when no payments exist', async () => {
    mockQueryResult({ data: [], error: null });
    const result = await getPayments();
    expect(result).toEqual({ data: [], error: null });
  });

  it('should return empty array and error on DB failure', async () => {
    mockQueryResult({ data: null, error: { message: 'timeout' } });
    const result = await getPayments();
    expect(result).toEqual({ data: [], error: 'timeout' });
  });

  it('should accept a status filter', async () => {
    mockQueryResult({ data: [], error: null });
    const result = await getPayments(0, 20, 'paid');
    expect(result.error).toBeNull();
  });

  it('should not apply status filter when status is "all"', async () => {
    mockQueryResult({ data: [], error: null });
    const result = await getPayments(0, 20, 'all');
    expect(result.error).toBeNull();
  });

  it('should accept a dateFilter parameter', async () => {
    mockQueryResult({ data: [], error: null });
    const result = await getPayments(0, 20, undefined, '2024-06-15');
    expect(result.error).toBeNull();
  });

  it('should apply pagination (page=1, pageSize=10)', async () => {
    mockQueryResult({ data: [], error: null });
    const result = await getPayments(1, 10);
    expect(result.error).toBeNull();
    expect(supabase.from).toHaveBeenCalledWith('payments');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// getPaymentsByPatientId
// ─────────────────────────────────────────────────────────────────────────────

describe('getPaymentsByPatientId', () => {
  it('should return empty array with auth error when user is not authenticated', async () => {
    mockGetUser(null);
    const result = await getPaymentsByPatientId('patient-uuid-001');
    expect(result).toEqual({ data: [], error: 'Not authenticated' });
  });

  it('should return payments for the given patient on success', async () => {
    const payments = [makePayment(), makePayment({ id: 'payment-uuid-002' })];
    mockQueryResult({ data: payments, error: null });
    const result = await getPaymentsByPatientId('patient-uuid-001');
    expect(result.error).toBeNull();
    expect(result.data).toHaveLength(2);
  });

  it('should return empty array when patient has no payments', async () => {
    mockQueryResult({ data: [], error: null });
    const result = await getPaymentsByPatientId('patient-uuid-001');
    expect(result).toEqual({ data: [], error: null });
  });

  it('should return error on DB failure', async () => {
    mockQueryResult({ data: null, error: { message: 'query failed' } });
    const result = await getPaymentsByPatientId('patient-uuid-001');
    expect(result).toEqual({ data: [], error: 'query failed' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// getRevenueStatistics — client-side aggregation logic
// ─────────────────────────────────────────────────────────────────────────────

describe('getRevenueStatistics', () => {
  const emptyStats = { totalPaid: 0, totalPending: 0, thisMonthPaid: 0 };

  // The totals are now summed by the `revenue_statistics` SQL function rather
  // than in JS, because selecting every payment row to add up here was
  // silently truncated by PostgREST at 1000 rows. What is testable without a
  // database is the wiring: the right function, the right arguments, and the
  // mapping of the row it returns.

  it('should return zeroed stats with auth error when user is not authenticated', async () => {
    mockGetUser(null);
    const result = await getRevenueStatistics();
    expect(result).toEqual({ data: emptyStats, error: 'Not authenticated' });
  });

  it('should call the revenue_statistics RPC bounded by the current month', async () => {
    mockQueryResult({ data: { total_paid: 0, total_pending: 0, this_month_paid: 0 }, error: null });
    await getRevenueStatistics();

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const firstOfMonth = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
    const lastOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const lastDay = `${lastOfMonth.getFullYear()}-${pad(lastOfMonth.getMonth() + 1)}-${pad(lastOfMonth.getDate())}`;

    expect(supabase.rpc).toHaveBeenCalledWith('revenue_statistics', {
      p_month_start: firstOfMonth,
      p_month_end: lastDay,
    });
  });

  it('should map the returned row onto the stats shape', async () => {
    mockQueryResult({
      data: { total_paid: 800, total_pending: 300, this_month_paid: 500 },
      error: null,
    });
    const result = await getRevenueStatistics();
    expect(result).toEqual({
      data: { totalPaid: 800, totalPending: 300, thisMonthPaid: 500 },
      error: null,
    });
  });

  it('should coerce numeric columns that arrive as strings', async () => {
    mockQueryResult({
      data: { total_paid: '1250.50', total_pending: '99.00', this_month_paid: '250.25' },
      error: null,
    });
    const result = await getRevenueStatistics();
    expect(result.data).toEqual({ totalPaid: 1250.5, totalPending: 99, thisMonthPaid: 250.25 });
  });

  it('should return zeroed stats when the row is empty (account with no payments)', async () => {
    mockQueryResult({ data: null, error: null });
    const result = await getRevenueStatistics();
    expect(result).toEqual({ data: emptyStats, error: null });
  });

  it('should return zeroed stats on DB error', async () => {
    mockQueryResult({ data: null, error: { message: 'DB connection error' } });
    const result = await getRevenueStatistics();
    expect(result).toEqual({ data: emptyStats, error: 'DB connection error' });
  });
});


// ─────────────────────────────────────────────────────────────────────────────
// createPayment
// ─────────────────────────────────────────────────────────────────────────────

describe('createPayment', () => {
  const input = {
    patient_id: 'patient-uuid-001',
    attendance_id: null,
    amount: 750,
    payment_type: 'physiotherapy_session' as const,
    payment_method: 'upi' as const,
    status: 'paid' as PaymentStatus,
    payment_date: '2024-07-01',
    notes: null,
    amount_paid: 750,
  };

  it('should return null with auth error when user is not authenticated', async () => {
    mockGetUser(null);
    const result = await createPayment(input);
    expect(result).toEqual({ data: null, error: 'Not authenticated' });
  });

  it('should return the created payment on success', async () => {
    const created = makePayment({ ...input, doctor_id: DOCTOR_ID });
    mockQueryResult({ data: created, error: null });
    const result = await createPayment(input);
    expect(result.error).toBeNull();
    expect(result.data?.amount).toBe(750);
    expect(result.data?.payment_type).toBe('physiotherapy_session');
  });

  it('should return null and error on DB error', async () => {
    mockQueryResult({ data: null, error: { message: 'constraint violation' } });
    const result = await createPayment(input);
    expect(result).toEqual({ data: null, error: 'constraint violation' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// updatePaymentStatus
// ─────────────────────────────────────────────────────────────────────────────

describe('updatePaymentStatus', () => {
  it('should return null with auth error when user is not authenticated', async () => {
    mockGetUser(null);
    const result = await updatePaymentStatus('payment-uuid-001', 'paid');
    expect(result).toEqual({ data: null, error: 'Not authenticated' });
  });

  it('should return the updated payment on a valid status transition', async () => {
    const updated = makePayment({ status: 'paid' });
    mockQueryResult({ data: updated, error: null });
    const result = await updatePaymentStatus('payment-uuid-001', 'paid');
    expect(result.error).toBeNull();
    expect(result.data?.status).toBe('paid');
  });

  it('should support all PaymentStatus values', async () => {
    const statuses: PaymentStatus[] = ['paid', 'pending', 'partially_paid'];
    for (const status of statuses) {
      mockQueryResult({ data: makePayment({ status }), error: null });
      const result = await updatePaymentStatus('payment-uuid-001', status);
      expect(result.error).toBeNull();
      expect(result.data?.status).toBe(status);
    }
  });

  it('should return null and error on DB error', async () => {
    mockQueryResult({ data: null, error: { message: 'record not found' } });
    const result = await updatePaymentStatus('bad-id', 'paid');
    expect(result).toEqual({ data: null, error: 'record not found' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// updatePayment (generic partial update)
// ─────────────────────────────────────────────────────────────────────────────

describe('updatePayment', () => {
  it('should return null with auth error when user is not authenticated', async () => {
    mockGetUser(null);
    const result = await updatePayment('payment-uuid-001', { amount: 1000 });
    expect(result).toEqual({ data: null, error: 'Not authenticated' });
  });

  it('should return the updated payment on success', async () => {
    const updated = makePayment({ amount: 1000, notes: 'Revised' });
    mockQueryResult({ data: updated, error: null });
    const result = await updatePayment('payment-uuid-001', { amount: 1000, notes: 'Revised' });
    expect(result.error).toBeNull();
    expect(result.data?.amount).toBe(1000);
  });

  it('should return { data: null, error: null } when DB returns null data without error', async () => {
    // updatePayment uses `(data as Payment) || null` — when data is null/undefined it returns null
    mockQueryResult({ data: null, error: null });
    const result = await updatePayment('payment-uuid-001', { notes: 'x' });
    expect(result.data).toBeNull();
    expect(result.error).toBeNull();
  });

  it('should return error string on DB error', async () => {
    mockQueryResult({ data: null, error: { message: 'update failed' } });
    const result = await updatePayment('bad-id', { amount: 0 });
    expect(result.error).toBe('update failed');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// deletePayment — hard delete
// ─────────────────────────────────────────────────────────────────────────────

describe('deletePayment', () => {
  it('should return auth error when user is not authenticated', async () => {
    mockGetUser(null);
    const result = await deletePayment('payment-uuid-001');
    expect(result).toEqual({ error: 'Not authenticated' });
  });

  it('should return { error: null } on successful delete', async () => {
    mockQueryResult({ data: null, error: null });
    const result = await deletePayment('payment-uuid-001');
    expect(result).toEqual({ error: null });
  });

  it('should return error string on DB error', async () => {
    mockQueryResult({ data: null, error: { message: 'record not found' } });
    const result = await deletePayment('bad-id');
    expect(result).toEqual({ error: 'record not found' });
  });

  it('should call supabase.from with "payments"', async () => {
    mockQueryResult({ data: null, error: null });
    await deletePayment('payment-uuid-001');
    expect(supabase.from).toHaveBeenCalledWith('payments');
  });
});
