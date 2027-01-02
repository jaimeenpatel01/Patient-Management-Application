/**
 * networkState.ts
 *
 * Module-level singleton that holds connectivity state and the current user's ID.
 * This is intentionally NOT a React hook so that service wrappers (plain async
 * functions) can read the state without depending on the React tree.
 *
 * NetworkContext is the only writer; everything else is a reader.
 *
 * It also publishes changes, so a React component that needs to *render*
 * connectivity can subscribe with `useSyncExternalStore` instead of a second
 * NetInfo listener. The snapshot object is replaced only when a value actually
 * changes, which is what makes it safe as a `getSnapshot` result.
 */

// ─── Snapshot ──────────────────────────────────────────────────────────────────

export interface NetworkSnapshot {
  /** Last value NetInfo reported. */
  isOnline: boolean;
  /** True while `syncEngine.processQueue()` is replaying the queue. */
  isSyncing: boolean;
  /** Queue length captured when the replay started; 0 when idle. */
  pendingCount: number;
}

let _snapshot: NetworkSnapshot = {
  isOnline: true,
  isSyncing: false,
  pendingCount: 0,
};

let _userId: string | null = null;

const listeners = new Set<() => void>();

function update(patch: Partial<NetworkSnapshot>): void {
  const next = { ..._snapshot, ...patch };
  if (
    next.isOnline === _snapshot.isOnline &&
    next.isSyncing === _snapshot.isSyncing &&
    next.pendingCount === _snapshot.pendingCount
  ) {
    return;
  }

  _snapshot = next;
  listeners.forEach((listener) => listener());
}

/** Subscribe to connectivity/sync changes. Returns an unsubscribe function. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Stable while nothing changes — safe to pass to `useSyncExternalStore`. */
export function getSnapshot(): NetworkSnapshot {
  return _snapshot;
}

// ─── Online / Offline ──────────────────────────────────────────────────────────

export function getIsOnline(): boolean {
  return _snapshot.isOnline;
}

export function setIsOnline(online: boolean): void {
  update({ isOnline: online });
}

// ─── Sync ──────────────────────────────────────────────────────────────────────

export function getIsSyncing(): boolean {
  return _snapshot.isSyncing;
}

export function setIsSyncing(syncing: boolean): void {
  update({ isSyncing: syncing });
}

export function getPendingCount(): number {
  return _snapshot.pendingCount;
}

export function setPendingCount(count: number): void {
  update({ pendingCount: count });
}

// ─── User ID (for offline auth — avoids supabase.auth.getUser() network call) ──

export function getUserId(): string | null {
  return _userId;
}

export function setUserId(id: string | null): void {
  _userId = id;
}
