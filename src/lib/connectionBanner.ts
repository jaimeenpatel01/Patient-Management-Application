/**
 * connectionBanner.ts
 *
 * The state machine behind the offline status strip, kept free of React and of
 * react-native so it can be unit-tested — same reasoning as `themePreference`
 * and `appointmentWindow`.
 *
 * The strip has three things to say, not one:
 *
 *   offline  →  "No internet connection"        (stays until the signal is back)
 *   syncing  →  "Back online · Syncing 3 changes"
 *   synced   →  "All changes saved"             (holds briefly, then leaves)
 *
 * Both clauses are sentence case: the detail reads as a second sentence after
 * the middot, not as a trailing fragment of the first.
 *
 * The confirmation is the point. Everything the doctor does offline is queued,
 * and the only moment they can learn it survived is when it replays.
 *
 * `pendingOffline` is the debounce: NetInfo reports a short disconnect during an
 * ordinary Wi-Fi → mobile handoff, so a doctor walking out of a clinic would see
 * the strip flash for half a second. Nothing is shown until the connection has
 * been gone for OFFLINE_DEBOUNCE_MS.
 */

export type ConnectionPhase =
  | 'hidden'
  /** Offline, but not long enough to be worth saying so. */
  | 'pendingOffline'
  | 'offline'
  | 'syncing'
  | 'synced';

export interface BannerState {
  phase: ConnectionPhase;
  /** Queued mutations being replayed; only meaningful while syncing. */
  pendingCount: number;
}

export type BannerEvent =
  | { type: 'offline' }
  /** OFFLINE_DEBOUNCE_MS has passed with no connection. */
  | { type: 'offline-confirmed' }
  | { type: 'online'; pendingCount: number }
  | { type: 'sync-finished' }
  /** SYNCED_HOLD_MS has passed since the confirmation appeared. */
  | { type: 'hold-elapsed' };

/** How long the connection must stay down before the strip appears. */
export const OFFLINE_DEBOUNCE_MS = 1500;

/** How long "All changes saved" stays up before sliding away. */
export const SYNCED_HOLD_MS = 2000;

export const initialBannerState: BannerState = { phase: 'hidden', pendingCount: 0 };

export function connectionBannerReducer(state: BannerState, event: BannerEvent): BannerState {
  switch (event.type) {
    case 'offline':
      // Already saying it (or already counting down to saying it).
      if (state.phase === 'offline' || state.phase === 'pendingOffline') return state;
      return { phase: 'pendingOffline', pendingCount: 0 };

    case 'offline-confirmed':
      if (state.phase !== 'pendingOffline') return state;
      return { phase: 'offline', pendingCount: 0 };

    case 'online':
      // Something to replay — report it, whether or not the strip was up.
      if (event.pendingCount > 0) {
        return { phase: 'syncing', pendingCount: event.pendingCount };
      }
      // Nothing to replay. Already online and mid-report — the queue draining
      // to zero is what `sync-finished` is for, and reading this as "nothing
      // happening" would cut the confirmation off before it was read.
      if (state.phase === 'syncing' || state.phase === 'synced') {
        return state;
      }
      // Confirm only if the doctor was actually told they were offline; a blip
      // that never surfaced resolves in silence.
      if (state.phase === 'offline') {
        return { phase: 'synced', pendingCount: 0 };
      }
      return initialBannerState;

    case 'sync-finished':
      if (state.phase !== 'syncing') return state;
      return { phase: 'synced', pendingCount: state.pendingCount };

    case 'hold-elapsed':
      if (state.phase !== 'synced') return state;
      return initialBannerState;
  }
}

export type BannerTone = 'warning' | 'info' | 'success';

export interface BannerContent {
  tone: BannerTone;
  title: string;
  /** Second clause, rendered after a middot. Null when the title says it all. */
  detail: string | null;
}

/** Null for the phases that draw nothing. */
export function describeBanner(state: BannerState): BannerContent | null {
  switch (state.phase) {
    case 'offline':
      return {
        tone: 'warning',
        title: 'No internet connection',
        detail: 'Changes will sync',
      };

    case 'syncing':
      return {
        tone: 'info',
        title: 'Back online',
        detail:
          state.pendingCount === 1
            ? 'Syncing 1 change'
            : `Syncing ${state.pendingCount} changes`,
      };

    case 'synced':
      return {
        tone: 'success',
        title: state.pendingCount > 0 ? 'All changes saved' : 'Back online',
        detail: null,
      };

    default:
      return null;
  }
}
