/**
 * otaUpdates.ts
 *
 * The decisions behind over-the-air updates, kept free of React and of
 * `expo-updates` so they can be unit-tested — same reasoning as
 * `connectionBanner` and `themePreference`. The hook that actually talks to
 * `expo-updates` is `src/hooks/useOtaUpdate.ts`.
 *
 * What an OTA update is, and what it is NOT
 * ─────────────────────────────────────────
 * An OTA update replaces the JavaScript bundle and the assets bundled with it.
 * It cannot change native code, so anything that needs a rebuild — a new Expo
 * module, a config-plugin change, a permission, an icon, a splash colour
 * written into `styles.xml` — still needs a Play Store release and is still
 * announced with the `min_app_version` prompt in the admin portal. The two
 * mechanisms never compete: see CLAUDE.md, "OTA updates".
 *
 * `runtimeVersion` is `{ policy: "appVersion" }`, so an update published while
 * `app.json` says `2.5.2` reaches installs of 2.5.2 and nothing else. That is
 * the safety net: JS published against native code it was never built for is
 * simply never offered.
 *
 * The flow this file describes
 * ────────────────────────────
 *   launch / foreground  →  checking  →  downloading  →  ready
 *                               └── nothing new ──────→  idle
 *
 * `ready` means a newer bundle is sitting on disk and one reload away. The
 * doctor is asked rather than interrupted: the app keeps running on the old
 * bundle until they tap Restart, or until the next cold start picks it up on
 * its own. Nothing is ever reloaded out from under someone mid-consultation.
 */

export type OtaPhase =
  | 'idle'
  /** Asking the server whether anything newer exists for this runtime version. */
  | 'checking'
  | 'downloading'
  /** A newer bundle is on disk; one reload away. */
  | 'ready'
  /** Ready, but the doctor waved the prompt away. It applies on the next launch. */
  | 'dismissed';

export interface OtaState {
  phase: OtaPhase;
  /**
   * When the server last *answered*, as `Date.now()`. Null until it has. A
   * check that never got through does not move it — see `shouldCheckNow`.
   */
  lastCheckedAt: number | null;
}

export type OtaEvent =
  | { type: 'check-started' }
  /** The server answered: nothing newer for this runtime version. */
  | { type: 'check-settled'; at: number }
  /** The check could not be made — no signal, or the server did not answer. */
  | { type: 'check-failed' }
  | { type: 'download-started' }
  | { type: 'download-finished' }
  /** The download failed. Not worth telling the doctor — the next check retries. */
  | { type: 'download-failed'; at: number }
  | { type: 'dismissed' };

/**
 * Minimum gap between checks.
 *
 * Android keeps a backgrounded app resident for days, so the foreground
 * listener fires every time a doctor switches back from the camera or a phone
 * call — dozens of times a session. Half an hour is far more often than a JS
 * fix is ever published and still cheap enough to be invisible.
 */
export const UPDATE_CHECK_THROTTLE_MS = 30 * 60 * 1000;

export const initialOtaState: OtaState = { phase: 'idle', lastCheckedAt: null };

/**
 * Whether a foreground (or launch) check is worth making.
 *
 * Deliberately takes `now` rather than reading the clock, so a test can drive
 * it. `lastCheckedAt` is null before the first check, which always runs.
 *
 * Note that only an ANSWER from the server moves `lastCheckedAt` — a check
 * that never got through does not. `networkState` defaults to online before
 * NetInfo has reported, so the launch check of an app opened on the Underground
 * is a guaranteed failure; burning the window on it would leave the doctor on
 * the old bundle for half an hour after they got signal back. The cost of the
 * other reading is one cheap manifest request per foreground while the network
 * is genuinely broken.
 */
export function shouldCheckNow(
  state: OtaState,
  now: number,
  throttleMs: number = UPDATE_CHECK_THROTTLE_MS
): boolean {
  // Already doing something about it. A second check would race the first and
  // could hand the same bundle to `fetchUpdateAsync` twice.
  if (state.phase !== 'idle') return false;
  if (state.lastCheckedAt === null) return true;
  return now - state.lastCheckedAt >= throttleMs;
}

export function otaReducer(state: OtaState, event: OtaEvent): OtaState {
  switch (event.type) {
    case 'check-started':
      // The timestamp is not written here. Re-entry while a check is in flight
      // is already blocked by `shouldCheckNow`'s phase test, and writing it up
      // front would mean a check that never reached the server still counted.
      if (state.phase !== 'idle') return state;
      return { ...state, phase: 'checking' };

    case 'check-settled':
      // Only a check can settle into idle. A download already in flight, or a
      // bundle already waiting, must not be thrown away by a late arrival.
      if (state.phase !== 'checking') return state;
      return { phase: 'idle', lastCheckedAt: event.at };

    case 'check-failed':
      if (state.phase !== 'checking') return state;
      // `lastCheckedAt` deliberately untouched: nothing was learned, so the
      // next foreground tries again rather than waiting out a window that was
      // never earned.
      return { ...state, phase: 'idle' };

    case 'download-started':
      if (state.phase !== 'checking') return state;
      return { ...state, phase: 'downloading' };

    case 'download-finished':
      if (state.phase !== 'downloading') return state;
      return { ...state, phase: 'ready' };

    case 'download-failed':
      if (state.phase !== 'downloading') return state;
      // This one DOES burn the window. The server answered, so the network is
      // up; retrying a bundle download on every foreground would be expensive
      // and is unlikely to go any better within the half hour.
      return { phase: 'idle', lastCheckedAt: event.at };

    case 'dismissed':
      if (state.phase !== 'ready') return state;
      return { ...state, phase: 'dismissed' };
  }
}

/** Whether the "an update is ready" prompt should be on screen. */
export function isUpdatePromptVisible(state: OtaState): boolean {
  return state.phase === 'ready';
}

// ─── Build identity ───────────────────────────────────────────────────────────

export interface BuildInfo {
  /** `app.json`'s `version`, i.e. what Play Store shows. */
  version: string;
  /** `Updates.updateId`, or null when running the bundle shipped in the build. */
  updateId: string | null;
  /** `Updates.isEmbeddedLaunch` — true when no OTA update has been applied. */
  isEmbedded: boolean;
}

/**
 * Short form of an update's UUID, for display only.
 *
 * Seven hex characters, the length git uses for a short SHA, and for the same
 * reason: long enough to name one thing among the handful that exist, short
 * enough to read down a phone line during a support call.
 */
export function shortUpdateId(updateId: string | null): string | null {
  if (!updateId) return null;
  const hex = updateId.replace(/-/g, '');
  if (hex.length === 0) return null;
  return hex.slice(0, 7);
}

/**
 * What the About screen shows.
 *
 * Under the `appVersion` runtime policy a JS-only fix ships WITHOUT bumping
 * `app.json`'s version — bumping it would move the runtime version and the
 * update would reach nobody. So two installs can both report 2.5.2 while
 * running different code, and the only way to tell them apart in a support
 * conversation is the update id.
 *
 *   "2.5.2"                    — the bundle that shipped in the build
 *   "2.5.2 · update a1b2c3d"   — an OTA update on top of it
 */
export function formatVersionLabel(info: BuildInfo): string {
  const short = info.isEmbedded ? null : shortUpdateId(info.updateId);
  return short ? `${info.version} · update ${short}` : info.version;
}
