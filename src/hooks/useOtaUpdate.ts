import { useCallback, useEffect, useReducer, useRef } from 'react';
import { AppState } from 'react-native';
import * as Updates from 'expo-updates';

import {
  initialOtaState,
  isUpdatePromptVisible,
  otaReducer,
  shouldCheckNow,
} from '@/lib/otaUpdates';
import { getIsOnline } from '@/lib/networkState';

/**
 * Over-the-air updates: check, download, offer a restart.
 *
 * The decisions live in `@/lib/otaUpdates` (pure, unit-tested); this hook is
 * only the part that has to touch `expo-updates`, `AppState` and the clock.
 *
 * Nothing here ever blocks the app. `app.json` sets `fallbackToCacheTimeout:
 * 0` and `checkAutomatically: "ON_ERROR_RECOVERY"`, so the native layer
 * launches on whatever bundle is already on disk and only checks by itself
 * when it is recovering from a crash on launch. The normal path is this hook:
 * it checks in the background, downloads in the background, and then *asks*.
 * A doctor mid-consultation is never reloaded out from under.
 *
 * `Updates.isEnabled` is false in Expo Go and in a dev client running off the
 * Metro server, so every call below is behind it — there is no update to fetch
 * in development and `checkForUpdateAsync` throws if you ask.
 */
export interface OtaUpdate {
  /** Whether to show the "update ready" prompt. */
  visible: boolean;
  /** Keep the new bundle on disk but stop asking; it applies on the next launch. */
  dismiss: () => void;
  /** Reload onto the downloaded bundle now. */
  restart: () => void;
}

export function useOtaUpdate(): OtaUpdate {
  const [state, dispatch] = useReducer(otaReducer, initialOtaState);

  // The reducer state is read inside an AppState listener that is registered
  // once, so it needs a ref to see anything but the first value. `dispatch` is
  // stable, so the listener itself never has to be re-registered.
  //
  // Written in an effect rather than during render: the React Compiler bails
  // out of the whole hook on `ref.current = x` in a render body ("Cannot
  // access refs during render"). Effects flush before any AppState callback
  // can run, so the listener never sees a stale phase.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (!Updates.isEnabled) return;

    const check = () => {
      // An offline check is a guaranteed failure that would still burn the
      // throttle window, so the doctor would be left on the old bundle until
      // half an hour after they got signal back.
      if (!getIsOnline()) return;
      if (!shouldCheckNow(stateRef.current, Date.now())) return;

      dispatch({ type: 'check-started' });

      // Promise chains rather than async/await with try/catch: the React
      // Compiler bails out of a whole component when it meets `try`/`finally`
      // or a conditional inside a `try`, silently. See CLAUDE.md.
      Updates.checkForUpdateAsync()
        .then((result) => {
          if (!result.isAvailable) {
            dispatch({ type: 'check-settled', at: Date.now() });
            return;
          }

          dispatch({ type: 'download-started' });

          Updates.fetchUpdateAsync()
            .then((fetched) => {
              dispatch(
                fetched.isNew
                  ? { type: 'download-finished' }
                  : { type: 'download-failed', at: Date.now() }
              );
            })
            // A half-downloaded bundle is never launched — expo-updates only
            // swaps one in once it is complete — so a failure here costs
            // nothing but the wait until the next check.
            .catch(() => dispatch({ type: 'download-failed', at: Date.now() }));
        })
        // `check-failed`, not `check-settled`: nothing was learned, so the
        // throttle window is not burned and the next foreground tries again.
        .catch(() => dispatch({ type: 'check-failed' }));
    };

    check();

    // Same reasoning as the forced-update gate next to it in `_layout.tsx`:
    // Android keeps a backgrounded app resident for days, so a doctor who
    // returns from the recents list would otherwise never check again after
    // their last cold start. `UPDATE_CHECK_THROTTLE_MS` is what keeps that
    // from turning into a request every time they switch apps.
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') check();
    });

    return () => subscription.remove();
  }, []);

  const dismiss = useCallback(() => dispatch({ type: 'dismissed' }), []);

  const restart = useCallback(() => {
    // Swallowed rather than surfaced: if the reload fails the app simply keeps
    // running on the bundle it is on, which is the state the doctor was
    // already in, and the update still applies on the next cold start.
    Updates.reloadAsync().catch(() => {});
  }, []);

  return {
    visible: isUpdatePromptVisible(state),
    dismiss,
    restart,
  };
}
