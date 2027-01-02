import {
  BannerEvent,
  BannerState,
  connectionBannerReducer,
  describeBanner,
  initialBannerState,
} from '../connectionBanner';

/** Replays a sequence from the initial state, the way the provider does. */
function run(...events: BannerEvent[]): BannerState {
  return events.reduce(connectionBannerReducer, initialBannerState);
}

describe('connectionBannerReducer', () => {
  it('does not show anything the moment the connection drops', () => {
    expect(run({ type: 'offline' })).toEqual({ phase: 'pendingOffline', pendingCount: 0 });
    expect(describeBanner(run({ type: 'offline' }))).toBeNull();
  });

  it('shows the strip once the debounce elapses', () => {
    const state = run({ type: 'offline' }, { type: 'offline-confirmed' });
    expect(state.phase).toBe('offline');
    expect(describeBanner(state)).toEqual({
      tone: 'warning',
      title: 'No internet connection',
      detail: 'Changes will sync',
    });
  });

  it('resolves a brief blip in silence', () => {
    // Offline and back before the debounce fired: nothing was ever shown, so
    // there is nothing to confirm either.
    const state = run({ type: 'offline' }, { type: 'online', pendingCount: 0 });
    expect(state).toEqual(initialBannerState);
    expect(describeBanner(state)).toBeNull();
  });

  it('ignores a debounce that fires after the connection already came back', () => {
    const state = run(
      { type: 'offline' },
      { type: 'online', pendingCount: 0 },
      { type: 'offline-confirmed' },
    );
    expect(state).toEqual(initialBannerState);
  });

  it('keeps the strip up across repeated offline events', () => {
    const state = run(
      { type: 'offline' },
      { type: 'offline-confirmed' },
      { type: 'offline' },
      { type: 'offline' },
    );
    expect(state.phase).toBe('offline');
  });

  it('confirms the reconnection when nothing was queued', () => {
    const state = run(
      { type: 'offline' },
      { type: 'offline-confirmed' },
      { type: 'online', pendingCount: 0 },
    );
    expect(describeBanner(state)).toEqual({
      tone: 'success',
      title: 'Back online',
      detail: null,
    });
  });

  it('reports the replay, then that it finished', () => {
    const syncing = run(
      { type: 'offline' },
      { type: 'offline-confirmed' },
      { type: 'online', pendingCount: 3 },
    );
    expect(describeBanner(syncing)).toEqual({
      tone: 'info',
      title: 'Back online',
      detail: 'Syncing 3 changes',
    });

    const done = connectionBannerReducer(syncing, { type: 'sync-finished' });
    expect(describeBanner(done)).toEqual({
      tone: 'success',
      title: 'All changes saved',
      detail: null,
    });
  });

  it('singularises one queued change', () => {
    const state = run({ type: 'online', pendingCount: 1 });
    expect(describeBanner(state)?.detail).toBe('Syncing 1 change');
  });

  it('reports a replay even when the strip was never shown', () => {
    // Queue left over from a previous session: the app launches online with
    // work to replay, and the doctor should still see it land.
    const state = run({ type: 'online', pendingCount: 2 });
    expect(state).toEqual({ phase: 'syncing', pendingCount: 2 });
  });

  it('holds the confirmation while the queue drains to zero', () => {
    // The provider re-reports `online` with the emptied count; that must not
    // be read as "nothing happening" and wipe the message mid-read.
    const syncing = run({ type: 'online', pendingCount: 2 });
    const drained = connectionBannerReducer(syncing, { type: 'online', pendingCount: 0 });
    expect(drained).toBe(syncing);

    const done = connectionBannerReducer(drained, { type: 'sync-finished' });
    expect(describeBanner(done)?.title).toBe('All changes saved');
    expect(connectionBannerReducer(done, { type: 'online', pendingCount: 0 })).toBe(done);
  });

  it('hides itself after the hold', () => {
    const state = run(
      { type: 'online', pendingCount: 2 },
      { type: 'sync-finished' },
      { type: 'hold-elapsed' },
    );
    expect(state).toEqual(initialBannerState);
    expect(describeBanner(state)).toBeNull();
  });

  it('replaces the confirmation when the connection drops again mid-hold', () => {
    const state = run(
      { type: 'online', pendingCount: 1 },
      { type: 'sync-finished' },
      { type: 'offline' },
    );
    expect(state.phase).toBe('pendingOffline');
  });

  it('ignores a stale hold timer', () => {
    const state = run({ type: 'offline' }, { type: 'offline-confirmed' }, { type: 'hold-elapsed' });
    expect(state.phase).toBe('offline');
  });

  it('ignores sync-finished outside a replay', () => {
    const state = run({ type: 'offline' }, { type: 'offline-confirmed' }, { type: 'sync-finished' });
    expect(state.phase).toBe('offline');
  });
});
