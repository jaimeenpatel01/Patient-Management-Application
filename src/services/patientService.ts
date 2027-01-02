import { getCurrentUser, supabase } from '@/lib/supabase';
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
  const user = await getCurrentUser();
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

// ─── Get a single patient by ID ───────────────────────────────

export async function getPatientById(id: string): Promise<{ data: Patient | null; error: string | null }> {
  const user = await getCurrentUser();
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
  const user = await getCurrentUser();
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
  const user = await getCurrentUser();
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

// ─── Delete a patient and everything attached to it ───────────

/**
 * Permanently deletes a patient. Every child row — attendances, appointments
 * and their series, consultations, diagnoses, treatments, payments and
 * document metadata — is removed by the `ON DELETE CASCADE` foreign keys, so
 * the single row delete is what wipes the record.
 *
 * Storage is the one thing the database can't reach: the files behind the
 * `documents` rows live in the `medical_documents` bucket and have to be
 * removed by hand, and they have to go *before* the cascade takes their paths
 * away. A storage failure is not fatal — an orphaned private file the app can
 * no longer reference must not leave the doctor stuck with a patient they
 * asked to delete.
 *
 * This is a hard delete on purpose. `is_active` is the Active/Inactive toggle
 * on the Patients tab, not a deleted flag.
 */
export async function deletePatient(id: string): Promise<{ error: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { error: 'Not authenticated' };

  // 1. Collect the storage paths while the document rows still exist.
  const { data: docs } = await supabase
    .from('documents')
    .select('storage_path')
    .eq('patient_id', id)
    .eq('doctor_id', user.id);

  const paths = ((docs as { storage_path: string | null }[] | null) ?? [])
    .map((d) => d.storage_path)
    .filter((path): path is string => !!path);

  // 2. Remove the files. Best-effort: see the note above.
  if (paths.length > 0) {
    await supabase.storage.from('medical_documents').remove(paths);
  }

  // 3. Delete the patient; the cascades take the rest.
  const { error } = await supabase
    .from('patients')
    .delete()
    .eq('id', id)
    .eq('doctor_id', user.id);

  if (error) return { error: error.message };
  return { error: null };
}
