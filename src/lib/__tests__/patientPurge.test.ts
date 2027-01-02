/**
 * Unit tests for the cache and queue cleanup behind a patient delete.
 *
 * Deleting a patient cascades on the server, so the client has to do the same
 * to the copies it holds: `offlineCache.removePatientData` for the cached rows
 * and `syncQueue.removeForPatient` for writes still waiting to replay.
 *
 * AsyncStorage is replaced with an in-memory map; expo-crypto only needs to
 * hand out unique IDs for enqueue().
 */

const store = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => store.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    removeItem: jest.fn(async (k: string) => void store.delete(k)),
    getAllKeys: jest.fn(async () => [...store.keys()]),
    multiGet: jest.fn(async (ks: string[]) => ks.map((k) => [k, store.get(k) ?? null])),
    multiSet: jest.fn(async (pairs: [string, string][]) => {
      pairs.forEach(([k, v]) => store.set(k, v));
    }),
    multiRemove: jest.fn(async (ks: string[]) => ks.forEach((k) => store.delete(k))),
  },
}));

let cryptoCounter = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `uuid-${++cryptoCounter}`,
}));

import * as offlineCache from '@/lib/offlineCache';
import * as syncQueue from '@/lib/syncQueue';

const DOOMED = 'patient-doomed';
const KEPT = 'patient-kept';

beforeEach(() => {
  store.clear();
  cryptoCounter = 0;
});

// ─────────────────────────────────────────────────────────────────────────────
// offlineCache.removePatientData
// ─────────────────────────────────────────────────────────────────────────────

describe('removePatientData', () => {
  async function seed() {
    await offlineCache.setCollection('patients', [
      { id: DOOMED, full_name: 'Doomed' },
      { id: KEPT, full_name: 'Kept' },
    ]);
    await offlineCache.setRecord('patients', { id: DOOMED, full_name: 'Doomed' });
    await offlineCache.setRecord('patients', { id: KEPT, full_name: 'Kept' });

    await offlineCache.setCollection('attendances', [
      { id: 'a1', patient_id: DOOMED },
      { id: 'a2', patient_id: KEPT },
    ]);
    await offlineCache.setRecord('payments', { id: 'pay1', patient_id: DOOMED });
    await offlineCache.setRecord('payments', { id: 'pay2', patient_id: KEPT });

    await offlineCache.setRelation('attendances', 'patient_id', DOOMED, [
      { id: 'a1', patient_id: DOOMED },
    ]);
    await offlineCache.setRelation('attendances', 'patient_id', KEPT, [
      { id: 'a2', patient_id: KEPT },
    ]);
    await offlineCache.setRelation('consultations', 'patient_id', DOOMED, [
      { id: 'c1', patient_id: DOOMED },
    ]);
  }

  it('should remove the patient record and its row in the collection', async () => {
    await seed();
    await offlineCache.removePatientData(DOOMED);

    expect(await offlineCache.getRecord('patients', DOOMED)).toBeNull();
    expect(await offlineCache.getCollection('patients')).toEqual([
      { id: KEPT, full_name: 'Kept' },
    ]);
  });

  it('should remove child rows from collections and single-record caches', async () => {
    await seed();
    await offlineCache.removePatientData(DOOMED);

    expect(await offlineCache.getCollection('attendances')).toEqual([
      { id: 'a2', patient_id: KEPT },
    ]);
    expect(await offlineCache.getRecord('payments', 'pay1')).toBeNull();
    expect(await offlineCache.getRecord('payments', 'pay2')).toEqual({
      id: 'pay2',
      patient_id: KEPT,
    });
  });

  it('should drop every relation list keyed on the deleted patient', async () => {
    await seed();
    await offlineCache.removePatientData(DOOMED);

    expect(await offlineCache.getRelation('attendances', 'patient_id', DOOMED)).toBeNull();
    expect(await offlineCache.getRelation('consultations', 'patient_id', DOOMED)).toBeNull();
  });

  it('should leave another patient untouched', async () => {
    await seed();
    await offlineCache.removePatientData(DOOMED);

    expect(await offlineCache.getRecord('patients', KEPT)).toEqual({
      id: KEPT,
      full_name: 'Kept',
    });
    expect(await offlineCache.getRelation('attendances', 'patient_id', KEPT)).toEqual([
      { id: 'a2', patient_id: KEPT },
    ]);
  });

  it('should leave non-cache keys alone', async () => {
    await seed();
    store.set('@sync:queue', '[]');
    store.set('app_theme', 'dark');
    await offlineCache.removePatientData(DOOMED);

    expect(store.get('app_theme')).toBe('dark');
    expect(store.get('@sync:queue')).toBe('[]');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// syncQueue.removeForPatient
// ─────────────────────────────────────────────────────────────────────────────

describe('removeForPatient', () => {
  it('should drop the patient own writes and every child write carrying its id', async () => {
    await syncQueue.enqueue({
      entity: 'patients',
      operation: 'update',
      recordId: DOOMED,
      payload: { full_name: 'Doomed' },
    });
    await syncQueue.enqueue({
      entity: 'payments',
      operation: 'create',
      recordId: 'tmp-pay',
      payload: { patient_id: DOOMED, amount: 500 },
    });
    await syncQueue.enqueue({
      entity: 'attendances',
      operation: 'create',
      recordId: 'tmp-att',
      payload: { patient_id: KEPT },
    });

    const hadPendingCreate = await syncQueue.removeForPatient(DOOMED);

    expect(hadPendingCreate).toBe(false);
    const left = await syncQueue.getAll();
    expect(left.map((e) => e.entity)).toEqual(['attendances']);
  });

  it('should drop entries that only depend on the patient temp id', async () => {
    await syncQueue.enqueue({
      entity: 'appointment_series',
      operation: 'create',
      recordId: 'tmp-series',
      payload: { start_date: '2027-01-04' },
      dependencies: [DOOMED],
    });

    await syncQueue.removeForPatient(DOOMED);
    expect(await syncQueue.getAll()).toEqual([]);
  });

  it('should report a pending create so the caller skips the server delete', async () => {
    await syncQueue.enqueue({
      entity: 'patients',
      operation: 'create',
      recordId: DOOMED,
      tempId: DOOMED,
      payload: { full_name: 'Never synced' },
    });

    expect(await syncQueue.removeForPatient(DOOMED)).toBe(true);
    expect(await syncQueue.getAll()).toEqual([]);
  });

  it('should leave the queue alone when the patient has nothing queued', async () => {
    await syncQueue.enqueue({
      entity: 'payments',
      operation: 'create',
      recordId: 'tmp-pay',
      payload: { patient_id: KEPT },
    });

    expect(await syncQueue.removeForPatient(DOOMED)).toBe(false);
    expect(await syncQueue.getAll()).toHaveLength(1);
  });
});
