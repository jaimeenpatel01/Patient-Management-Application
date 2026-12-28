import { supabase } from '@/lib/supabase';
import type { Patient } from '@/types';

// ─── Fetch all patients for the current doctor ────────────────

/**
 * PostgREST caps any single response at `db-max-rows` (1000 by default) with no
 * error, so one unbounded request silently dropped every patient past the
 * 1000th name alphabetically.
 */
const MAX_ROWS_PER_REQUEST = 1000;

/** Hard stop, so a paging loop can never run away. */
const MAX_PATIENTS = 20000;

export type PatientStatusFilter = 'active' | 'inactive' | 'all';

/** One page of patients, ordered by name. */
export async function getPatientsPage(
  status: PatientStatusFilter = 'active',
  page = 0,
  pageSize = 20,
): Promise<{ data: Patient[]; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: [], error: 'Not authenticated' };

  let query = supabase
    .from('patients')
    .select('*')
    .eq('doctor_id', user.id);

  if (status === 'active') {
    query = query.eq('is_active', true);
  } else if (status === 'inactive') {
    query = query.eq('is_active', false);
  }

  const from = page * pageSize;
  const { data, error } = await query
    .order('full_name', { ascending: true })
    .range(from, from + pageSize - 1);

  if (error) return { data: [], error: error.message };
  return { data: (data as Patient[]) ?? [], error: null };
}

/**
 * Every patient, for callers that genuinely need the whole set — the offline
 * cache warm-up, the exports and the patient pickers. Pages internally so the
 * 1000-row cap cannot truncate the result. Screens that render a long list
 * should use getPatientsPage instead.
 */
export async function getPatients(status: PatientStatusFilter = 'active'): Promise<{ data: Patient[]; error: string | null }> {
  const all: Patient[] = [];

  for (let page = 0; all.length < MAX_PATIENTS; page++) {
    const { data, error } = await getPatientsPage(status, page, MAX_ROWS_PER_REQUEST);
    if (error) return { data: [], error };

    all.push(...data);
    if (data.length < MAX_ROWS_PER_REQUEST) break;
  }

  return { data: all, error: null };
}

// ─── Search patients by name or phone ─────────────────────────

export async function searchPatients(query: string): Promise<{ data: Patient[]; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: [], error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('patients')
    .select('*')
    .eq('doctor_id', user.id)
    .eq('is_active', true)
    .or(`full_name.ilike.%${query}%,phone.ilike.%${query}%`)
    .order('full_name', { ascending: true });

  if (error) return { data: [], error: error.message };
  return { data: (data as Patient[]) ?? [], error: null };
}

// ─── Get a single patient by ID ───────────────────────────────

export async function getPatientById(id: string): Promise<{ data: Patient | null; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('patients')
    .select('*')
    .eq('id', id)
    .eq('doctor_id', user.id)
    .single();

  if (error) return { data: null, error: error.message };
  return { data: data as Patient, error: null };
}

// ─── Create a new patient ─────────────────────────────────────

export type CreatePatientInput = Omit<Patient, 'id' | 'doctor_id' | 'is_active' | 'created_at' | 'updated_at'>;

export async function createPatient(input: CreatePatientInput): Promise<{ data: Patient | null; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('patients')
    .insert({
      ...input,
      doctor_id: user.id,
    })
    .select()
    .single();

  if (error) return { data: null, error: error.message };
  return { data: data as Patient, error: null };
}

// ─── Update an existing patient ───────────────────────────────

export type UpdatePatientInput = Partial<Omit<Patient, 'id' | 'doctor_id' | 'created_at' | 'updated_at'>>;

export async function updatePatient(id: string, input: UpdatePatientInput): Promise<{ data: Patient | null; error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('patients')
    .update(input)
    .eq('id', id)
    .eq('doctor_id', user.id)
    .select()
    .single();

  if (error) return { data: null, error: error.message };
  return { data: data as Patient, error: null };
}

// ─── Soft-delete a patient (set is_active = false) ────────────

export async function deletePatient(id: string): Promise<{ error: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { error } = await supabase
    .from('patients')
    .update({ is_active: false })
    .eq('id', id)
    .eq('doctor_id', user.id);

  if (error) return { error: error.message };
  return { error: null };
}
