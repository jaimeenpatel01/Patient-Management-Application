/**
 * ConnectionStatusContext.tsx
 *
 * The one place the offline strip's state machine runs.
 *
 * `NetworkProvider` deliberately publishes nothing — connectivity lives in the
 * `networkState` singleton so plain async services can read it without the React
 * tree. Its own note says that a screen which needs to *render* sync state
 * should get its own context rather than revive that one, which is this.
 *
 * It is narrow on purpose: the only consumer is `OfflineBanner`, so a
 * connectivity change re-renders the strip and nothing else. The NetInfo
 * listener is not duplicated either — this subscribes to the singleton that
 * `NetworkProvider` already writes.
 */

import React, { createContext, useContext, useEffect, useReducer, useSyncExternalStore } from 'react';

import { getSnapshot, subscribe } from '@/lib/networkState';
import {
  BannerState,
  OFFLINE_DEBOUNCE_MS,
  SYNCED_HOLD_MS,
  connectionBannerReducer,
  initialBannerState,
} from '@/lib/connectionBanner';

const ConnectionStatusContext = createContext<BannerState>(initialBannerState);

export function ConnectionStatusProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(connectionBannerReducer, initialBannerState);
  const { isOnline, isSyncing, pendingCount } = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  // Connectivity, and the queue length alongside it. The count is part of this
  // rather than of its own effect because the reducer needs it to choose
  // between "syncing 3 changes" and a bare "Back online" — and because
  // NetworkProvider publishes it a tick *after* flipping `isOnline` (it has to
  // read the queue first), so a replay would otherwise never reach the strip.
  // The reducer ignores the count dropping back to zero while the strip is
  // mid-report; `sync-finished` below is what ends a replay.
  useEffect(() => {
    if (isOnline) {
      dispatch({ type: 'online', pendingCount });
    } else {
      dispatch({ type: 'offline' });
    }
  }, [isOnline, pendingCount]);

  useEffect(() => {
    if (!isSyncing) {
      dispatch({ type: 'sync-finished' });
    }
  }, [isSyncing]);

  // Debounce: an ordinary Wi-Fi → mobile handoff reports a disconnect for a few
  // hundred milliseconds, and a strip that flashes on every street corner is
  // worse than no strip.
  useEffect(() => {
    if (state.phase !== 'pendingOffline') return;

    const timer = setTimeout(() => dispatch({ type: 'offline-confirmed' }), OFFLINE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [state.phase]);

  // The confirmation is read, not acted on, so it leaves by itself.
  useEffect(() => {
    if (state.phase !== 'synced') return;

    const timer = setTimeout(() => dispatch({ type: 'hold-elapsed' }), SYNCED_HOLD_MS);
    return () => clearTimeout(timer);
  }, [state.phase]);

  return (
    <ConnectionStatusContext.Provider value={state}>{children}</ConnectionStatusContext.Provider>
  );
}

/**
 * Current strip state. Falls back to "nothing to show" outside the provider, so
 * a screen rendered in isolation (a test, a preview) doesn't have to wrap it.
 */
export function useConnectionStatus(): BannerState {
  return useContext(ConnectionStatusContext);
}
