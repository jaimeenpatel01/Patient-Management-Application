import { supabase } from '@/lib/supabase';
import { toLocalDateString } from '@/lib/formatters';
import type { Payment, PaymentStatus, Patient } from '@/types';

export type PaymentWithPatient = Payment & {
  patient: Pick<Patient, 'full_name' | 'phone'>;
};

// ─── Fetch payments for a doctor ────────────────────────────────

export async function getPayments(page = 0, pageSize = 20, status?: string, dateFilter?: string): Promise<{ data: PaymentWithPatient[]; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: [], error: 'Not authenticated' };

  let query = supabase
    .from('payments')
    .select(`
      *,
      patient:patients(full_name, phone)
    `)
    .eq('doctor_id', user.id);

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }
  
  if (dateFilter) {
    query = query.eq('payment_date', dateFilter);
  }

  const from = page * pageSize;
  const to = from + pageSize - 1;

  query = query
    .order('payment_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .range(from, to);

  const { data, error } = await query;

  if (error) return { data: [], error: error.message };

  // Note: PostgREST returns a single object for one-to-many relationships if it's actually many-to-one, 
  // but typed as array by some clients if not single(). 
  // The type of patient will be correctly inferred if we handle it as a single object per payment.
  return { data: (data as any) as PaymentWithPatient[], error: null };
}

// ─── Fetch payments for a patient ───────────────────────────────

export async function getPaymentsByPatientId(patientId: string): Promise<{ data: Payment[]; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: [], error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('patient_id', patientId)
    .order('payment_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (error) return { data: [], error: error.message };
  return { data: data as Payment[], error: null };
}

// ─── Get Revenue Statistics ─────────────────────────────────────

export interface RevenueStats {
  totalPaid: number;
  totalPending: number;
  thisMonthPaid: number;
}

export async function getRevenueStatistics(): Promise<{ data: RevenueStats; error: string | null }> {
  const empty: RevenueStats = { totalPaid: 0, totalPending: 0, thisMonthPaid: 0 };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: empty, error: 'Not authenticated' };

  // Summed in SQL. Reading every payment row and adding them up here meant
  // PostgREST's 1000-row cap silently cut the totals short, and because the
  // query had no ORDER BY the rows it dropped were the most recent ones.
  const now = new Date();
  const monthStart = toLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEnd = toLocalDateString(new Date(now.getFullYear(), now.getMonth() + 1, 0));

  const { data, error } = await supabase
    .rpc('revenue_statistics', { p_month_start: monthStart, p_month_end: monthEnd })
    .single();

  if (error) return { data: empty, error: error.message };

  const row = (data ?? {}) as {
    total_paid: number | string | null;
    total_pending: number | string | null;
    this_month_paid: number | string | null;
  };
  const toNumber = (value: number | string | null | undefined): number => Number(value ?? 0) || 0;

  return {
    data: {
      totalPaid: toNumber(row.total_paid),
      totalPending: toNumber(row.total_pending),
      thisMonthPaid: toNumber(row.this_month_paid),
    },
    error: null,
  };
}


// ─── Create a new payment ───────────────────────────────────────

export type CreatePaymentInput = Omit<Payment, 'id' | 'doctor_id' | 'created_at' | 'updated_at'>;

export async function createPayment(input: CreatePaymentInput): Promise<{ data: Payment | null; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('payments')
    .insert({
      ...input,
      doctor_id: user.id,
    })
    .select()
    .single();

  if (error) return { data: null, error: error.message };
  return { data: data as Payment, error: null };
}

// ─── Update payment status ──────────────────────────────────────

export async function updatePaymentStatus(id: string, status: PaymentStatus): Promise<{ data: Payment | null; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('payments')
    .update({ status })
    .eq('id', id)
    .eq('doctor_id', user.id)
    .select()
    .single();

  if (error) return { data: null, error: error.message };
  return { data: data as Payment, error: null };
}

export async function updatePayment(id: string, input: Partial<Omit<Payment, 'id' | 'doctor_id' | 'created_at' | 'updated_at'>>): Promise<{ data: Payment | null; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('payments')
    .update(input)
    .eq('id', id)
    .eq('doctor_id', user.id)
    .select()
    .single();
  return { data: (data as Payment) || null, error: error?.message || null };
}

export async function deletePayment(id: string): Promise<{ error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { error } = await supabase
    .from('payments')
    .delete()
    .eq('id', id)
    .eq('doctor_id', user.id);
  return { error: error?.message || null };
}
