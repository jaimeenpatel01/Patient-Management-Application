/**
 * attendanceService.offline.ts
 *
 * Drop-in replacements for all attendanceService functions.
 * Identical function signatures — screens only change the import path.
 */

import * as attendanceService from '@/services/attendanceService';
import type { Attendance, Patient } from '@/types';
import { getIsOnline, getUserId } from '@/lib/networkState';
import * as offlineCache from '@/lib/offlineCache';
import * as syncQueue from '@/lib/syncQueue';
import * as Crypto from 'expo-crypto';

const ENTITY = 'attendances';

/**
 * Upper bound on the cached collection. The warm-up fetches 100 and paging the
 * Attendance tab can extend that, but an unbounded merge would let a single
 * data export (which reads 5000 at a time) park most of the table in
 * AsyncStorage.
 */
const MAX_CACHED_ATTENDANCES = 200;

/** Newest first — the order every caller renders in. */
function sortNewestFirst(records: Attendance[]): Attendance[] {
  return [...records].sort((a, b) => {
    const dateCmp = b.attendance_date.localeCompare(a.attendance_date);
    if (dateCmp !== 0) return dateCmp;
    return b.attendance_time.localeCompare(a.attendance_time);
  });
}

/**
 * Merge a freshly fetched page into the cached collection rather than
 * replacing it. Callers read different slices — the Attendance tab 20 rows at
 * a time, the sync warm-up 100, a data export 5000 — so a replace let whichever
 * ran last decide how much history survived offline, and routinely shrank the
 * warmed window down to a single screen.
 */
async function mergeIntoCache(records: Attendance[]): Promise<void> {
  const cached = (await offlineCache.getCollection<Attendance>(ENTITY)) ?? [];
  const byId = new Map(cached.map((a) => [a.id, a]));
  for (const record of records) byId.set(record.id, record);

  const merged = sortNewestFirst([...byId.values()]);
  await offlineCache.setCollection<Attendance>(ENTITY, merged.slice(0, MAX_CACHED_ATTENDANCES));
}

/** The patient a cached attendance belongs to, so its relation list can be pruned. */
async function cachedPatientId(id: string): Promise<string | undefined> {
  const record =
    (await offlineCache.getRecord<Attendance>(ENTITY, id)) ??
    (await offlineCache.getCollection<Attendance>(ENTITY))?.find((a) => a.id === id);
  return record?.patient_id;
}

/** Keep the patient's relation list in step with a written record. */
async function syncRelation(record: Attendance, previousPatientId?: string): Promise<void> {
  if (previousPatientId && previousPatientId !== record.patient_id) {
    await offlineCache.removeFromRelation<Attendance>(
      ENTITY,
      'patient_id',
      previousPatientId,
      record.id,
    );
  }
  await offlineCache.upsertIntoRelation<Attendance>(
    ENTITY,
    'patient_id',
    record.patient_id,
    record,
  );
}

/** Drop a deleted record from its patient's relation list. */
async function pruneRelation(patientId: string | undefined, id: string): Promise<void> {
  if (!patientId) return;
  await offlineCache.removeFromRelation<Attendance>(ENTITY, 'patient_id', patientId, id);
}

function strip<T extends object>(record: T): T {
  const { _pendingSync, ...clean } = record as any;
  void _pendingSync;
  return clean as T;
}
function stripAll<T extends object>(records: T[]): T[] {
  return records.map(strip);
}

/** Back-fill patient.full_name from the patients cache for records that are missing it. */
async function enrichWithPatientName(records: Attendance[]): Promise<Attendance[]> {
  const patients = await offlineCache.getCollection<Patient>('patients');
  if (!patients || patients.length === 0) return records;
  const patientMap = new Map(patients.map((p) => [p.id, p]));

  return records.map((a) => {
    if (a.patient?.full_name && a.patient.full_name !== 'Unknown Patient') return a;
    const p = patientMap.get(a.patient_id);
    if (!p) return a;
    return { ...a, patient: { full_name: p.full_name } };
  });
}

// ─── getAttendances ────────────────────────────────────────────────────────────

export async function getAttendances(
  date?: string,
  page = 0,
  pageSize = 20,
): Promise<{ data: Attendance[]; error: string | null }> {
  if (getIsOnline()) {
    try {
      const result = await attendanceService.getAttendances(date, page, pageSize);
      if (!result.error && result.data) {
        if (!date && page === 0) {
          // Merge, never replace — see mergeIntoCache.
          await mergeIntoCache(result.data);
        }
      }
      return result;
    } catch {
      // Fall through
    }
  }

  // Offline path — filter and paginate in-memory
  const cached = await offlineCache.getCollection<Attendance>(ENTITY);
  if (cached === null) return { data: [], error: 'Offline — no cached data available' };

  let filtered = cached;
  if (date) {
    filtered = cached.filter((a) => a.attendance_date === date);
  }

  filtered = sortNewestFirst(filtered);

  const from = page * pageSize;
  const paginated = filtered.slice(from, from + pageSize);
  const enriched = await enrichWithPatientName(paginated);

  return { data: stripAll(enriched), error: null };
}

// ─── getAttendancesByPatientId ────────────────────────────────────────────────

export async function getAttendancesByPatientId(
  patientId: string,
): Promise<{ data: Attendance[]; error: string | null }> {
  if (getIsOnline()) {
    try {
      const result = await attendanceService.getAttendancesByPatientId(patientId);
      if (!result.error && result.data) {
        await offlineCache.setRelation<Attendance>(ENTITY, 'patient_id', patientId, result.data);
      }
      return result;
    } catch {
      // Fall through
    }
  }

  const cached = await offlineCache.getRelation<Attendance>(ENTITY, 'patient_id', patientId);
  if (cached !== null) {
    return { data: stripAll(await enrichWithPatientName(sortNewestFirst(cached))), error: null };
  }

  // Fallback: filter the main collection. It only holds a recent window, so
  // this can be short — but a partial history beats an empty screen.
  const all = await offlineCache.getCollection<Attendance>(ENTITY);
  if (!all) return { data: [], error: 'Offline — no cached data available' };
  const filtered = sortNewestFirst(all.filter((a) => a.patient_id === patientId));
  return { data: stripAll(await enrichWithPatientName(filtered)), error: null };
}

// ─── getAttendanceById ────────────────────────────────────────────────────────

export async function getAttendanceById(
  id: string,
): Promise<{ data: Attendance | null; error: string | null }> {
  if (getIsOnline()) {
    try {
      const result = await attendanceService.getAttendanceById(id);
      if (!result.error && result.data) {
        await offlineCache.setRecord<Attendance>(ENTITY, result.data);
      }
      return result;
    } catch {
      // Fall through
    }
  }

  const cached =
    (await offlineCache.getRecord<Attendance>(ENTITY, id)) ??
    (await offlineCache.getCollection<Attendance>(ENTITY))?.find((a) => a.id === id) ??
    null;

  if (!cached) return { data: null, error: 'Offline — attendance not cached' };
  return { data: strip(cached), error: null };
}

// ─── createAttendance ─────────────────────────────────────────────────────────

export async function createAttendance(
  input: Omit<Attendance, 'id' | 'created_at' | 'updated_at' | 'doctor_id'>,
): Promise<{ data: Attendance | null; error: string | null }> {
  if (getIsOnline()) {
    try {
      const result = await attendanceService.createAttendance(input);
      if (!result.error && result.data) {
        await offlineCache.setRecord<Attendance>(ENTITY, result.data);
        await syncRelation(result.data);
      }
      return result;
    } catch {
      // Fall through
    }
  }

  const userId = getUserId() ?? 'unknown';
  const tempId = Crypto.randomUUID();
  const now = new Date().toISOString();

  let patientName = 'Unknown Patient';
  if (input.patient_id) {
    const p = await offlineCache.getRecord<Patient>('patients', input.patient_id);
    if (p) patientName = p.full_name;
  }

  const optimistic: Attendance = {
    id: tempId,
    doctor_id: userId,
    created_at: now,
    updated_at: now,
    patient: { full_name: patientName },
    ...input,
  };

  await offlineCache.setRecord<Attendance>(ENTITY, optimistic);
  await syncRelation(optimistic);

  // If patient_id looks like a temp UUID, mark it as a dependency
  const dependencies = input.patient_id?.startsWith('temp-') ? [input.patient_id] : [];

  await syncQueue.enqueue({
    entity: ENTITY,
    operation: 'create',
    recordId: tempId,
    tempId,
    payload: input as unknown as Record<string, unknown>,
    dependencies,
  });

  return { data: strip(optimistic), error: null };
}

// ─── updateAttendance ─────────────────────────────────────────────────────────

export async function updateAttendance(
  id: string,
  input: Partial<Omit<Attendance, 'id' | 'created_at' | 'updated_at' | 'doctor_id'>>,
): Promise<{ data: Attendance | null; error: string | null }> {
  // Read before the write: if the visit is reassigned to another patient, the
  // old patient's relation list still has to lose it.
  const previousPatientId = await cachedPatientId(id);

  if (getIsOnline()) {
    try {
      const result = await attendanceService.updateAttendance(id, input);
      if (!result.error && result.data) {
        await offlineCache.setRecord<Attendance>(ENTITY, result.data);
        await syncRelation(result.data, previousPatientId);
      }
      return result;
    } catch {
      // Fall through
    }
  }

  const existing = await offlineCache.getRecord<Attendance>(ENTITY, id);
  if (!existing) return { data: null, error: 'Offline — attendance not cached' };

  const updated: Attendance = { ...existing, ...input, updated_at: new Date().toISOString() };
  await offlineCache.setRecord<Attendance>(ENTITY, updated);
  await syncRelation(updated, previousPatientId);
  await syncQueue.enqueue({
    entity: ENTITY,
    operation: 'update',
    recordId: id,
    payload: input as Record<string, unknown>,
  });

  return { data: strip(updated), error: null };
}

// ─── deleteAttendance ─────────────────────────────────────────────────────────

export async function deleteAttendance(
  id: string,
): Promise<{ error: string | null }> {
  // Read before the write — removeRecord drops it from the collection, which
  // is where the patient link is found.
  const patientId = await cachedPatientId(id);

  if (getIsOnline()) {
    try {
      const result = await attendanceService.deleteAttendance(id);
      if (!result.error) {
        await offlineCache.removeRecord<Attendance>(ENTITY, id);
        await pruneRelation(patientId, id);
      }
      return result;
    } catch {
      // Fall through
    }
  }

  await offlineCache.removeRecord<Attendance>(ENTITY, id);
  await pruneRelation(patientId, id);
  await syncQueue.enqueue({
    entity: ENTITY,
    operation: 'delete',
    recordId: id,
    payload: {},
  });

  return { error: null };
}
