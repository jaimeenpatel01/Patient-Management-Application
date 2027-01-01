import { supabase } from '@/lib/supabase';

/**
 * The dashboard's summary numbers.
 *
 * This used to be three nested windows (daily/weekly/monthly), of which the UI
 * rendered exactly one — and that one was a rolling 30 days, while the payments
 * screen showed the calendar month, so the two screens disagreed by design.
 * Both now read `revenue_statistics`, so there is one definition of earnings.
 */
export interface DashboardStats {
  activePatients: number;
  totalPatients: number;
  /** Lifetime collected: SUM(amount_paid). */
  totalEarnings: number;
  /** Lifetime owed: SUM(amount - amount_paid). */
  outstanding: number;
}

function formatDate(date: Date): string {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}

const toNumber = (value: number | string | null | undefined): number => Number(value ?? 0) || 0;

export async function getDashboardStats(): Promise<{ data: DashboardStats | null; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: 'Not authenticated' };

  // One request for the whole screen (migration 020). This used to be three:
  // two `count=exact` head queries against patients and a revenue_statistics
  // call, all for four numbers shown side by side.
  //
  // Aggregating in SQL is also what keeps the money totals correct at all —
  // PostgREST caps any response at db-max-rows (1000) silently, so summing
  // payment rows in JS quietly stopped counting the most recent ones.
  const { data, error } = await supabase.rpc('dashboard_summary').single();

  if (error) return { data: null, error: error.message };

  const row = (data ?? {}) as {
    active_patients: number | null;
    total_patients: number | null;
    total_earnings: number | string | null;
    outstanding: number | string | null;
  };

  return {
    data: {
      activePatients: row.active_patients ?? 0,
      totalPatients: row.total_patients ?? 0,
      totalEarnings: toNumber(row.total_earnings),
      outstanding: toNumber(row.outstanding),
    },
    error: null,
  };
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
