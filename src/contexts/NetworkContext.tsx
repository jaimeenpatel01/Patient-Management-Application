/**
 * NetworkContext.tsx
 *
 * Monitors network connectivity via @react-native-community/netinfo.
 * On offline→online transition it runs the sync engine.
 * Also warms the cache on first launch (while online).
 *
 * Despite the name this exposes no React context. Connectivity and the current
 * user id live in the module-level `networkState` singleton, which is what the
 * plain services and every `.offline` module actually read — a context would be
 * a second copy of the same two values. It previously published `isOnline`,
 * `pendingSyncCount`, `isSyncing` and `lastSyncedAt`, none of which any screen
 * ever rendered; tracking them meant an AsyncStorage read on mount plus a
 * re-render of the whole app subtree on every connectivity change and every
 * sync, for nobody. When a screen does need to show sync state, it gets its own
 * context rather than reviving this one — `ConnectionStatusContext`, which the
 * offline strip subscribes to and nothing else does.
 */

import React, { useEffect, useRef } from 'react';
import NetInfo from '@react-native-community/netinfo';

import { setIsOnline, setIsSyncing, setPendingCount, setUserId } from '@/lib/networkState';
import { processQueue } from '@/lib/syncEngine';
import * as syncQueue from '@/lib/syncQueue';
import * as offlineCache from '@/lib/offlineCache';

// ─── Cache warming ─────────────────────────────────────────────────────────────
// Pre-fetch and cache key collections on first online launch so the app
// has fresh data for its first offline session.
import { getPatients } from '@/services/patientService';
import { getAttendances } from '@/services/attendanceService';
import { getPayments } from '@/services/paymentService';

async function warmCache(): Promise<void> {
  try {
    const [patientsRes, attendancesRes, paymentsRes] = await Promise.allSettled([
      getPatients('all'),
      getAttendances(undefined, 0, 100),
      getPayments(0, 100),
    ]);

    if (patientsRes.status === 'fulfilled' && patientsRes.value.data?.length) {
      await offlineCache.setCollection('patients', patientsRes.value.data);
    }
    if (attendancesRes.status === 'fulfilled' && attendancesRes.value.data?.length) {
      await offlineCache.setCollection('attendances', attendancesRes.value.data);
    }
    if (paymentsRes.status === 'fulfilled' && paymentsRes.value.data?.length) {
      await offlineCache.setCollection('payments', paymentsRes.value.data);
    }
  } catch {
    // Non-critical
  }
}

// ─── Provider ──────────────────────────────────────────────────────────────────

interface NetworkProviderProps {
  children: React.ReactNode;
  /** Pass the authenticated user's ID so the module-level singleton stays in sync. */
  userId?: string | null;
}

export function NetworkProvider({ children, userId }: NetworkProviderProps) {
  const wasOnline = useRef(true);
  const cacheWarmed = useRef(false);

  // Keep the module-level singleton up-to-date
  useEffect(() => {
    setUserId(userId ?? null);
  }, [userId]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = !!(state.isConnected && state.isInternetReachable !== false);

      setIsOnline(online); // module-level singleton

      if (online && !wasOnline.current) {
        // Just came back online — trigger sync. Nothing awaits this, so the
        // catch is what keeps a replay failure from surfacing as an unhandled
        // rejection; processQueue already tallies per-entry failures itself.
        //
        // The queue length and the in-flight flag are published so the offline
        // strip can say "Syncing 3 changes" and then "all changes saved" —
        // that confirmation is the only moment a doctor learns the work they
        // did offline survived. The count is read before the replay starts,
        // because processQueue() empties the queue as it goes.
        syncQueue
          .getAll()
          .then((entries) => {
            setPendingCount(entries.length);
            setIsSyncing(true);
            return processQueue();
          })
          .catch(() => {})
          .then(() => {
            // Count first: the strip keeps the number it was given when the
            // replay started, and clearing the flag is what ends it.
            setPendingCount(0);
            setIsSyncing(false);
          });
      }

      if (online && !cacheWarmed.current) {
        cacheWarmed.current = true;
        warmCache();
      }

      wasOnline.current = online;
    });

    return unsubscribe;
  }, []);

  return <>{children}</>;
}
