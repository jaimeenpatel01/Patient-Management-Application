/**
 * Tests for `topUpSeriesIfNeeded`.
 *
 * This path had no coverage, and it is the one the Appointments tab now runs
 * *beside* its list read rather than in front of it — so the screen trusts the
 * returned `added` count to decide whether a re-read is warranted. It also
 * gained an RPC (`series_last_occurrence`, migration 021) with a fallback for
 * databases that have not had 021 applied yet, and batches its inserts.
 *
 * The shared `__mocks__/supabase` helper holds a single global result for every
 * query, which cannot express "the series query returns A, then the RPC returns
 * B, then the insert returns C". This file therefore drives its own mock that
 * resolves per table / per RPC.
 */

type Result = { data: unknown; error: unknown };

const state: {
  user: { id: string } | null;
  series: Result;
  rpc: Result;
  lastPerSeries: Record<string, Result>;
  insert: Result;
  inserted: Record<string, unknown>[][];
  rpcCalls: { fn: string; args: unknown }[];
  fallbackQueries: number;
} = {
  user: { id: 'doctor-1' },
  series: { data: [], error: null },
  rpc: { data: [], error: null },
  lastPerSeries: {},
  insert: { data: null, error: null },
  inserted: [],
  rpcCalls: [],
  fallbackQueries: 0,
};

jest.mock('@/lib/supabase', () => ({
  getCurrentUser: jest.fn(() => Promise.resolve(state.user)),
  supabase: {
    rpc: jest.fn((fn: string, args: unknown) => {
      state.rpcCalls.push({ fn, args });
      return Promise.resolve(state.rpc);
    }),
    from: jest.fn((table: string) => {
      // Per-chain context, so concurrent fallback queries don't trample
      // each other's `series_id` filter.
      const ctx: { seriesId?: string } = {};

      const chain: Record<string, unknown> = {};
      const passthrough = ['select', 'order', 'limit', 'neq', 'in', 'is'];
      for (const m of passthrough) chain[m] = jest.fn(() => chain);

      chain.eq = jest.fn((col: string, val: string) => {
        if (col === 'series_id') ctx.seriesId = val;
        return chain;
      });

      chain.insert = jest.fn((rows: Record<string, unknown>[]) => {
        state.inserted.push(rows);
        return Promise.resolve(state.insert);
      });

      (chain as { then: (r: (v: Result) => unknown) => Promise<unknown> }).then = (resolve) => {
        if (table === 'appointment_series') return Promise.resolve(state.series).then(resolve);
        // appointments, filtered by series_id → the per-series fallback query
        state.fallbackQueries += 1;
        const res = (ctx.seriesId && state.lastPerSeries[ctx.seriesId]) || { data: [], error: null };
        return Promise.resolve(res).then(resolve);
      };

      return chain;
    }),
  },
}));

import { topUpSeriesIfNeeded } from '@/services/appointmentService';

/** ISO date `days` from today, which is what needsTopUp compares against. */
function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function ongoingSeries(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    doctor_id: 'doctor-1',
    patient_id: `patient-for-${id}`,
    status: 'active',
    end_type: 'ongoing',
    frequency: 'weekly',
    days_of_week: [1],
    start_date: isoInDays(-60),
    end_date: null,
    occurrences_count: null,
    start_time: '09:00',
    duration_minutes: 30,
    notes: null,
    ...overrides,
  };
}

beforeEach(() => {
  state.user = { id: 'doctor-1' };
  state.series = { data: [], error: null };
  state.rpc = { data: [], error: null };
  state.lastPerSeries = {};
  state.insert = { data: null, error: null };
  state.inserted = [];
  state.rpcCalls = [];
  state.fallbackQueries = 0;
  jest.clearAllMocks();
});

describe('topUpSeriesIfNeeded', () => {
  it('reports not authenticated without touching the database', async () => {
    state.user = null;

    const result = await topUpSeriesIfNeeded();

    expect(result).toEqual({ added: 0, error: 'Not authenticated' });
    expect(state.rpcCalls).toHaveLength(0);
    expect(state.inserted).toHaveLength(0);
  });

  it('does no further work when the doctor has no ongoing series', async () => {
    state.series = { data: [], error: null };

    const result = await topUpSeriesIfNeeded();

    expect(result).toEqual({ added: 0, error: null });
    // The RPC is the expensive part; it must not fire for an empty set.
    expect(state.rpcCalls).toHaveLength(0);
    expect(state.inserted).toHaveLength(0);
  });

  it('surfaces a failure to read the series list', async () => {
    state.series = { data: null, error: { message: 'boom' } };

    const result = await topUpSeriesIfNeeded();

    expect(result).toEqual({ added: 0, error: 'boom' });
  });

  it('adds nothing when every series already reaches past the top-up threshold', async () => {
    // needsTopUp only fires once the last occurrence falls inside 14 days.
    state.series = { data: [ongoingSeries('s1')], error: null };
    state.rpc = { data: [{ series_id: 's1', last_date: isoInDays(45) }], error: null };

    const result = await topUpSeriesIfNeeded();

    expect(result).toEqual({ added: 0, error: null });
    expect(state.inserted).toHaveLength(0);
  });

  it('asks for every series in a single RPC call, not one query each', async () => {
    state.series = {
      data: [ongoingSeries('s1'), ongoingSeries('s2'), ongoingSeries('s3')],
      error: null,
    };
    state.rpc = {
      data: [
        { series_id: 's1', last_date: isoInDays(40) },
        { series_id: 's2', last_date: isoInDays(40) },
        { series_id: 's3', last_date: isoInDays(40) },
      ],
      error: null,
    };

    await topUpSeriesIfNeeded();

    expect(state.rpcCalls).toEqual([
      { fn: 'series_last_occurrence', args: { p_series_ids: ['s1', 's2', 's3'] } },
    ]);
    // The whole point: no per-series round trips on the happy path.
    expect(state.fallbackQueries).toBe(0);
  });

  it('generates occurrences from the day after the last one, in one batched insert', async () => {
    const lastDate = isoInDays(3); // inside the 14-day threshold → needs top-up
    state.series = { data: [ongoingSeries('s1'), ongoingSeries('s2')], error: null };
    state.rpc = {
      data: [
        { series_id: 's1', last_date: lastDate },
        { series_id: 's2', last_date: lastDate },
      ],
      error: null,
    };

    const result = await topUpSeriesIfNeeded();

    expect(result.error).toBeNull();
    expect(result.added).toBeGreaterThan(0);

    // Two series topped up, but only ever one insert round trip.
    expect(state.inserted).toHaveLength(1);
    const rows = state.inserted[0];
    expect(rows).toHaveLength(result.added);

    // Rows carry the series' own patient, time and duration.
    expect(rows.every((r) => r.doctor_id === 'doctor-1')).toBe(true);
    expect(rows.every((r) => r.appointment_time === '09:00')).toBe(true);
    expect(new Set(rows.map((r) => r.series_id))).toEqual(new Set(['s1', 's2']));
    expect(rows.find((r) => r.series_id === 's1')?.patient_id).toBe('patient-for-s1');

    // Nothing on or before the last existing occurrence.
    expect(rows.every((r) => (r.appointment_date as string) > lastDate)).toBe(true);
  });

  it('falls back to per-series queries when the RPC is absent', async () => {
    // What a database without migration 021 returns for an unknown function.
    state.rpc = { data: null, error: { message: 'function does not exist' } };
    state.series = { data: [ongoingSeries('s1'), ongoingSeries('s2')], error: null };
    state.lastPerSeries = {
      s1: { data: [{ appointment_date: isoInDays(40) }], error: null },
      s2: { data: [{ appointment_date: isoInDays(40) }], error: null },
    };

    const result = await topUpSeriesIfNeeded();

    // Fell back, read both series, and correctly decided neither was due.
    expect(state.fallbackQueries).toBe(2);
    expect(result).toEqual({ added: 0, error: null });
    expect(state.inserted).toHaveLength(0);
  });

  it('still tops up correctly via the fallback path', async () => {
    state.rpc = { data: null, error: { message: 'function does not exist' } };
    state.series = { data: [ongoingSeries('s1')], error: null };
    state.lastPerSeries = { s1: { data: [{ appointment_date: isoInDays(2) }], error: null } };

    const result = await topUpSeriesIfNeeded();

    expect(result.error).toBeNull();
    expect(result.added).toBeGreaterThan(0);
    expect(state.inserted).toHaveLength(1);
  });

  it('treats a series with no occurrences as needing a full generation', async () => {
    // The RPC GROUP BY omits series that have no rows at all, exactly as the
    // old per-series query returned none for them.
    state.series = { data: [ongoingSeries('s1')], error: null };
    state.rpc = { data: [], error: null };

    const result = await topUpSeriesIfNeeded();

    expect(result.added).toBeGreaterThan(0);
    const dates = state.inserted[0].map((r) => r.appointment_date as string);

    // Generated from the series start, not from today — a series whose
    // occurrences were never created must be filled in from the beginning.
    expect(dates[0] >= isoInDays(-60)).toBe(true);
    expect(dates[0] < isoInDays(-53)).toBe(true); // within the first week of the start

    // days_of_week: [1] — every generated date is a Monday.
    expect(dates.every((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 1)).toBe(true);
  });

  it('reports an insert failure rather than claiming it added rows', async () => {
    state.series = { data: [ongoingSeries('s1')], error: null };
    state.rpc = { data: [{ series_id: 's1', last_date: isoInDays(2) }], error: null };
    state.insert = { data: null, error: { message: 'insert denied' } };

    const result = await topUpSeriesIfNeeded();

    expect(result).toEqual({ added: 0, error: 'insert denied' });
  });
});
