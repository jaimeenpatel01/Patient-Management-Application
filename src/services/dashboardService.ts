import { supabase } from '@/lib/supabase';

export type DashboardFilter = 'daily' | 'weekly' | 'monthly';

export interface OverviewStats {
  activePatients: number;
  totalPatients: number;
  collected: number;
  pending: number;
}

export interface PaymentStats {
  totalPatients: number; // For backward compatibility in payment section
  revenue: number;
  outstanding: number;
}

export interface DashboardStats {
  daily: {
    overview: OverviewStats;
    payment: PaymentStats;
  };
  weekly: {
    overview: OverviewStats;
    payment: PaymentStats;
  };
  monthly: {
    overview: OverviewStats;
    payment: PaymentStats;
  };
}

function getFilterDateRange(filter: DashboardFilter): { startDate: Date, endDate: Date } {
  const now = new Date();
  const endDate = new Date(now);
  endDate.setHours(23, 59, 59, 999);

  const startDate = new Date(now);
  startDate.setHours(0, 0, 0, 0);

  if (filter === 'weekly') {
    startDate.setDate(now.getDate() - 6);
  } else if (filter === 'monthly') {
    startDate.setDate(now.getDate() - 29);
  }

  return { startDate, endDate };
}

function formatDate(date: Date): string {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}

/** One row of public.dashboard_payment_stats. */
interface PaymentWindowRow {
  collected: number | string | null;
  pending: number | string | null;
  payment_patients: number | null;
}

const toNumber = (value: number | string | null | undefined): number => Number(value ?? 0) || 0;

export async function getDashboardStats(): Promise<{ data: DashboardStats | null; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: 'Not authenticated' };

  try {
    const filters: DashboardFilter[] = ['daily', 'weekly', 'monthly'];
    const ranges = filters.map((filter) => {
      const { startDate, endDate } = getFilterDateRange(filter);
      return { filter, start: formatDate(startDate), end: formatDate(endDate) };
    });

    // The payment windows are aggregated in SQL. Summing them here meant
    // selecting every payment row, which PostgREST silently truncates at
    // db-max-rows (1000) — so past that the totals stopped counting the most
    // recent payments. Each RPC returns a single row instead.
    const [counts, windows] = await Promise.all([
      Promise.all([
        supabase
          .from('patients')
          .select('*', { count: 'exact', head: true })
          .eq('doctor_id', user.id),
        supabase
          .from('patients')
          .select('*', { count: 'exact', head: true })
          .eq('doctor_id', user.id)
          .eq('is_active', true),
      ]),
      Promise.all(
        ranges.map((r) =>
          supabase.rpc('dashboard_payment_stats', { p_start: r.start, p_end: r.end }).single()
        )
      ),
    ]);

    const [{ count: totalPatientsCount, error: totalErr }, { count: activePatientsCount, error: activeErr }] = counts;
    if (totalErr) throw new Error(totalErr.message);
    if (activeErr) throw new Error(activeErr.message);

    const stats = {} as DashboardStats;

    ranges.forEach((range, i) => {
      const { data, error } = windows[i];
      if (error) throw new Error(error.message);

      const row = (data ?? {}) as PaymentWindowRow;
      const collected = toNumber(row.collected);
      const pending = toNumber(row.pending);

      stats[range.filter] = {
        overview: {
          activePatients: activePatientsCount || 0,
          totalPatients: totalPatientsCount || 0,
          collected,
          pending,
        },
        payment: {
          totalPatients: row.payment_patients ?? 0,
          revenue: collected,
          outstanding: pending,
        },
      };
    });

    return { data: stats, error: null };
  } catch (error: any) {
    return { data: null, error: error.message };
  }
}

// ─── Revenue Trend (last N months) ─────────────────────────────

export interface MonthlyRevenuePoint {
  key: string;   // 'YYYY-MM'
  label: string; // 'Sep 2026'
  total: number;
}

export async function getRevenueTrend(monthsBack: number = 6): Promise<{ data: MonthlyRevenuePoint[]; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: [], error: 'Not authenticated' };

  try {
    const now = new Date();
    const rangeStart = new Date(now.getFullYear(), now.getMonth() - (monthsBack - 1), 1);

    // Grouped in SQL — see the note in getDashboardStats.
    const { data, error } = await supabase.rpc('revenue_trend', {
      p_start: formatDate(rangeStart),
    });

    if (error) throw new Error(error.message);

    // Build empty month buckets for the requested range, oldest first
    const buckets: MonthlyRevenuePoint[] = [];
    for (let i = monthsBack - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      buckets.push({ key, label, total: 0 });
    }
    const bucketByKey = new Map(buckets.map(b => [b.key, b]));

    for (const row of (data ?? []) as { month_key: string; total: number | string }[]) {
      const bucket = bucketByKey.get(row.month_key);
      if (bucket) bucket.total = toNumber(row.total);
    }

    return { data: buckets, error: null };
  } catch (error: any) {
    return { data: [], error: error.message };
  }
}

// ─── Patient Retention (new vs. returning this month) ──────────

export interface PatientRetentionStats {
  newPatients: number;
  returningPatients: number;
  totalActivePatients: number;
}

export async function getPatientRetentionStats(): Promise<{ data: PatientRetentionStats; error: string | null }> {
  const empty: PatientRetentionStats = { newPatients: 0, returningPatients: 0, totalActivePatients: 0 };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: empty, error: 'Not authenticated' };

  try {
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    // Aggregated in SQL — this used to read every attendance row the doctor
    // had ever recorded, which PostgREST truncates at 1000.
    const { data, error } = await supabase
      .rpc('patient_retention_stats', { p_month_key: currentMonthKey })
      .single();

    if (error) throw new Error(error.message);

    const row = (data ?? {}) as { new_patients: number | null; returning_patients: number | null };
    const newPatients = row.new_patients ?? 0;
    const returningPatients = row.returning_patients ?? 0;

    return {
      data: { newPatients, returningPatients, totalActivePatients: newPatients + returningPatients },
      error: null,
    };
  } catch (error: any) {
    return { data: empty, error: error.message };
  }
}

// ─── Attendance Patterns (this month) ───────────────────────────
// Note: attendances have no status/no-show column (see Attendance type),
// so this reports average sessions per patient and the most active
// patients this month instead of no-show rates.

export interface ActivePatientStat {
  patientId: string;
  fullName: string;
  sessionCount: number;
}

export interface AttendanceInsights {
  totalSessionsThisMonth: number;
  activePatientsThisMonth: number;
  averageSessionsPerPatient: number;
  topPatients: ActivePatientStat[];
}

export async function getAttendanceInsights(topN: number = 5): Promise<{ data: AttendanceInsights; error: string | null }> {
  const empty: AttendanceInsights = {
    totalSessionsThisMonth: 0,
    activePatientsThisMonth: 0,
    averageSessionsPerPatient: 0,
    topPatients: [],
  };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: empty, error: 'Not authenticated' };

  try {
    const now = new Date();
    const monthStart = formatDate(new Date(now.getFullYear(), now.getMonth(), 1));
    const monthEnd = formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));

    const { data, error } = await supabase
      .from('attendances')
      .select('patient_id, attendance_date, patient:patients(full_name)')
      .eq('doctor_id', user.id)
      .gte('attendance_date', monthStart)
      .lte('attendance_date', monthEnd);

    if (error) throw new Error(error.message);

    const rows = (data || []) as unknown as { patient_id: string; patient: { full_name: string } | null }[];

    const counts = new Map<string, { fullName: string; count: number }>();
    for (const row of rows) {
      const existing = counts.get(row.patient_id);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(row.patient_id, { fullName: row.patient?.full_name || 'Unknown', count: 1 });
      }
    }

    const totalSessionsThisMonth = rows.length;
    const activePatientsThisMonth = counts.size;
    const averageSessionsPerPatient = activePatientsThisMonth > 0
      ? totalSessionsThisMonth / activePatientsThisMonth
      : 0;

    const topPatients = Array.from(counts.entries())
      .map(([patientId, v]) => ({ patientId, fullName: v.fullName, sessionCount: v.count }))
      .sort((a, b) => b.sessionCount - a.sessionCount)
      .slice(0, topN);

    return {
      data: { totalSessionsThisMonth, activePatientsThisMonth, averageSessionsPerPatient, topPatients },
      error: null,
    };
  } catch (error: any) {
    return { data: empty, error: error.message };
  }
}

// ─── Top Diagnoses (this quarter) ───────────────────────────────

export interface DiagnosisFrequency {
  title: string;
  count: number;
}

export async function getTopDiagnoses(monthsBack: number = 3, limit: number = 8): Promise<{ data: DiagnosisFrequency[]; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: [], error: 'Not authenticated' };

  try {
    const now = new Date();
    const rangeStart = formatDate(new Date(now.getFullYear(), now.getMonth() - (monthsBack - 1), 1));

    const { data, error } = await supabase
      .from('diagnoses')
      .select('title, diagnosis_date')
      .eq('doctor_id', user.id)
      .gte('diagnosis_date', rangeStart);

    if (error) throw new Error(error.message);

    const counts = new Map<string, number>();
    for (const d of data || []) {
      const key = (d.title || '').trim();
      if (!key) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
    }

    const result = Array.from(counts.entries())
      .map(([title, count]) => ({ title, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);

    return { data: result, error: null };
  } catch (error: any) {
    return { data: [], error: error.message };
  }
}
