/**
 * offlineCache.ts
 *
 * AsyncStorage-backed cache layer for offline data.
 *
 * Key scheme:
 *   @cache:{entity}               → collection (T[])
 *   @cache:{entity}:{id}          → single record (T)
 *   @cache:{entity}:by:{fk}:{val} → relation list (T[])
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Key builders ──────────────────────────────────────────────────────────────

const collectionKey = (entity: string) => `@cache:${entity}`;
const recordKey = (entity: string, id: string) => `@cache:${entity}:${id}`;
const relationKey = (entity: string, fk: string, fkValue: string) =>
  `@cache:${entity}:by:${fk}:${fkValue}`;

// ─── Collection helpers ────────────────────────────────────────────────────────

export async function getCollection<T>(entity: string): Promise<T[] | null> {
  try {
    const raw = await AsyncStorage.getItem(collectionKey(entity));
    if (!raw) return null;
    return JSON.parse(raw) as T[];
  } catch {
    return null;
  }
}

export async function setCollection<T>(entity: string, data: T[]): Promise<void> {
  try {
    await AsyncStorage.setItem(collectionKey(entity), JSON.stringify(data));
  } catch {
    // Silently fail — cache writes are best-effort
  }
}

// ─── Single-record helpers ─────────────────────────────────────────────────────

export async function getRecord<T>(entity: string, id: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(recordKey(entity, id));
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Save a single record AND upsert it into the collection cache so both
 * views stay consistent without a full re-fetch.
 */
export async function setRecord<T extends { id: string }>(
  entity: string,
  record: T,
): Promise<void> {
  try {
    await AsyncStorage.setItem(recordKey(entity, record.id), JSON.stringify(record));

    // Upsert into the collection cache
    const existing = await getCollection<T>(entity);
    if (existing !== null) {
      const idx = existing.findIndex((r) => r.id === record.id);
      if (idx >= 0) {
        existing[idx] = record;
      } else {
        existing.unshift(record);
      }
      await setCollection(entity, existing);
    }
  } catch {
    // Silently fail
  }
}

// ─── Relation helpers ──────────────────────────────────────────────────────────

export async function getRelation<T>(
  entity: string,
  fk: string,
  fkValue: string,
): Promise<T[] | null> {
  try {
    const raw = await AsyncStorage.getItem(relationKey(entity, fk, fkValue));
    if (!raw) return null;
    return JSON.parse(raw) as T[];
  } catch {
    return null;
  }
}

export async function setRelation<T>(
  entity: string,
  fk: string,
  fkValue: string,
  data: T[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(relationKey(entity, fk, fkValue), JSON.stringify(data));
  } catch {
    // Silently fail
  }
}

// ─── Remove a record ──────────────────────────────────────────────────────────

export async function removeRecord<T extends { id: string }>(
  entity: string,
  id: string,
): Promise<void> {
  try {
    // Remove the single-record entry
    await AsyncStorage.removeItem(recordKey(entity, id));

    // Also remove from the collection cache
    const existing = await getCollection<T>(entity);
    if (existing !== null) {
      const filtered = existing.filter((r) => r.id !== id);
      await setCollection(entity, filtered);
    }
  } catch {
    // Silently fail
  }
}

// ─── Upsert into a relation list ──────────────────────────────────────────────

export async function upsertIntoRelation<T extends { id: string }>(
  entity: string,
  fk: string,
  fkValue: string,
  record: T,
): Promise<void> {
  try {
    const existing = await getRelation<T>(entity, fk, fkValue);
    if (existing !== null) {
      const idx = existing.findIndex((r) => r.id === record.id);
      if (idx >= 0) {
        existing[idx] = record;
      } else {
        existing.unshift(record);
      }
      await setRelation(entity, fk, fkValue, existing);
    }
  } catch {
    // Silently fail
  }
}

// ─── Remove a record from a relation list ─────────────────────────────────────

export async function removeFromRelation<T extends { id: string }>(
  entity: string,
  fk: string,
  fkValue: string,
  id: string,
): Promise<void> {
  try {
    const existing = await getRelation<T>(entity, fk, fkValue);
    // A missing relation list means "not cached", not "empty" — leave it alone
    // so it isn't mistaken for a complete list on the next read.
    if (existing === null) return;
    await setRelation(
      entity,
      fk,
      fkValue,
      existing.filter((r) => r.id !== id),
    );
  } catch {
    // Silently fail
  }
}

// ─── Remove a patient and every cached row belonging to it ────────────────────

/**
 * Wipes every trace of one patient from the cache: its own record, its entry
 * in every collection, each `by:patient_id:<id>` relation list, and any record
 * or collection row carrying that `patient_id` (attendances, payments,
 * appointments and series, consultations, diagnoses, treatments, documents).
 *
 * It scans the keys rather than taking a list of entities so a new offline
 * entity is covered the day it is added — a patient delete that left rows
 * behind would show them again on the next offline read.
 */
export async function removePatientData(patientId: string): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter((k) => k.startsWith('@cache:'));
    if (cacheKeys.length === 0) return;

    const belongsToPatient = (row: unknown): boolean => {
      if (!row || typeof row !== 'object') return false;
      const r = row as Record<string, unknown>;
      return r.patient_id === patientId || r.id === patientId;
    };

    const toRemove: string[] = [];
    const toRewrite: [string, string][] = [];

    const entries = await AsyncStorage.multiGet(cacheKeys);
    for (const [key, raw] of entries) {
      // Relation lists are keyed by the foreign key value, so the patient's
      // own lists go whole.
      if (key.endsWith(`:by:patient_id:${patientId}`)) {
        toRemove.push(key);
        continue;
      }
      if (!raw) continue;

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }

      if (Array.isArray(parsed)) {
        const kept = parsed.filter((row) => !belongsToPatient(row));
        if (kept.length !== parsed.length) toRewrite.push([key, JSON.stringify(kept)]);
      } else if (belongsToPatient(parsed)) {
        toRemove.push(key);
      }
    }

    if (toRemove.length > 0) await AsyncStorage.multiRemove(toRemove);
    if (toRewrite.length > 0) await AsyncStorage.multiSet(toRewrite);
  } catch {
    // Silently fail — cache writes are best-effort
  }
}

// ─── Clear everything on logout ────────────────────────────────────────────────

export async function clearAll(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter((k) => k.startsWith('@cache:'));
    if (cacheKeys.length > 0) {
      await AsyncStorage.multiRemove(cacheKeys);
    }
  } catch {
    // Silently fail
  }
}
