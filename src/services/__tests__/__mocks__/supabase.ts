/**
 * Reusable Supabase mock factory for service tests.
 *
 * Usage in a test file:
 *   jest.mock('@/lib/supabase', () => require('./__mocks__/supabase'));
 *
 * Then control outcomes per-test via the exported mock query builder:
 *   mockQueryResult({ data: [...], error: null });
 *   mockGetUser({ id: 'doctor-uuid' });
 */

// ── Query builder chain ───────────────────────────────────────────────────────
// Every Supabase query method returns `this` until the terminal await resolves.
// We store the final { data, error } in `_queryResult` and override it per test.

let _queryResult: { data: unknown; error: unknown } = { data: null, error: null };
let _authUser: { id: string } | null = { id: 'doctor-uuid' };

/** Call this in beforeEach / it to set what the next query will return. */
export function mockQueryResult(result: { data: unknown; error: unknown }): void {
  _queryResult = result;
}

/** Call this to simulate an authenticated (or unauthenticated) user. */
export function mockGetUser(user: { id: string } | null): void {
  _authUser = user;
}

// Chain builder — every method returns itself so chaining works naturally.
// The object is then awaited; the Promise resolves to `_queryResult`.
function makeChain(): object {
  const chain: Record<string, unknown> = {};
  const methods = [
    'select', 'insert', 'update', 'delete', 'upsert',
    'eq', 'neq', 'or', 'ilike', 'in', 'is',
    'order', 'range', 'single', 'limit',
  ] as const;

  for (const m of methods) {
    chain[m] = jest.fn(() => chain);
  }

  // Make the chain thenable so `await query` works
  type QueryResult = { data: unknown; error: unknown };
  type ResolveFn = (value: QueryResult) => QueryResult | PromiseLike<QueryResult>;
  (chain as { then: (r: ResolveFn) => Promise<QueryResult> }).then = (resolve: ResolveFn) =>
    Promise.resolve(_queryResult).then(resolve);

  return chain;
}

// ── Storage ───────────────────────────────────────────────────────────────────
// Only the calls services actually make; each resolves to { data, error }.

let _storageResult: { data: unknown; error: unknown } = { data: null, error: null };

/** Set what the next storage call resolves to. */
export function mockStorageResult(result: { data: unknown; error: unknown }): void {
  _storageResult = result;
}

export const storageRemove = jest.fn(() => Promise.resolve(_storageResult));
export const storageUpload = jest.fn(() => Promise.resolve(_storageResult));
export const storageCreateSignedUrl = jest.fn(() => Promise.resolve(_storageResult));

const _storageBucket = {
  remove: storageRemove,
  upload: storageUpload,
  createSignedUrl: storageCreateSignedUrl,
};

const _chain = makeChain();

export const supabase = {
  auth: {
    getUser: jest.fn(() =>
      Promise.resolve({ data: { user: _authUser }, error: null })
    ),
    getSession: jest.fn(() =>
      Promise.resolve({
        data: { session: _authUser ? { user: _authUser } : null },
        error: null,
      })
    ),
  },
  from: jest.fn(() => _chain),
  // RPCs resolve through the same chain, so `.single()` still works.
  rpc: jest.fn(() => _chain),
  storage: { from: jest.fn(() => _storageBucket) },
};

/**
 * Mirrors `getCurrentUser` in the real module. Services call this instead of
 * `supabase.auth.getUser()`, so `mockGetUser(null)` still drives every
 * "Not authenticated" assertion.
 */
export const getCurrentUser = jest.fn(() => Promise.resolve(_authUser));

/** Reset every mock and stub result to its default. Call from beforeEach. */
export function resetSupabaseMock(): void {
  _queryResult = { data: null, error: null };
  _storageResult = { data: null, error: null };
  _authUser = { id: 'doctor-uuid' };
  storageRemove.mockClear();
  storageUpload.mockClear();
  storageCreateSignedUrl.mockClear();
}
