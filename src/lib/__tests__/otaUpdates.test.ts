import {
  UPDATE_CHECK_THROTTLE_MS,
  formatVersionLabel,
  initialOtaState,
  isUpdatePromptVisible,
  otaReducer,
  shortUpdateId,
  shouldCheckNow,
  type OtaEvent,
  type OtaState,
} from '@/lib/otaUpdates';

const run = (state: OtaState, ...events: OtaEvent[]): OtaState =>
  events.reduce(otaReducer, state);

const AT = 1_000_000;

/** A check that reached the server and found nothing new. */
const emptyCheck = (at: number): OtaEvent[] => [
  { type: 'check-started' },
  { type: 'check-settled', at },
];

describe('shouldCheckNow', () => {
  it('always checks the first time', () => {
    expect(shouldCheckNow(initialOtaState, AT)).toBe(true);
  });

  it('refuses a second check inside the throttle window', () => {
    const checked = run(initialOtaState, ...emptyCheck(AT));
    expect(shouldCheckNow(checked, AT + UPDATE_CHECK_THROTTLE_MS - 1)).toBe(false);
  });

  it('checks again once the window has passed', () => {
    const checked = run(initialOtaState, ...emptyCheck(AT));
    expect(shouldCheckNow(checked, AT + UPDATE_CHECK_THROTTLE_MS)).toBe(true);
  });

  // Foregrounding fires repeatedly; a check started by the last one must not be
  // raced by the next, or the same bundle gets handed to fetchUpdateAsync twice.
  it.each<[OtaState['phase']]>([['checking'], ['downloading'], ['ready'], ['dismissed']])(
    'refuses while %s, however stale the last check is',
    (phase) => {
      expect(shouldCheckNow({ phase, lastCheckedAt: 0 }, AT)).toBe(false);
    }
  );
});

describe('otaReducer', () => {
  it('walks check → download → ready', () => {
    const state = run(
      initialOtaState,
      { type: 'check-started' },
      { type: 'download-started' },
      { type: 'download-finished' }
    );
    expect(state.phase).toBe('ready');
    expect(isUpdatePromptVisible(state)).toBe(true);
  });

  it('returns to idle when nothing new is available', () => {
    const state = run(initialOtaState, ...emptyCheck(AT));
    expect(state).toEqual({ phase: 'idle', lastCheckedAt: AT });
    expect(isUpdatePromptVisible(state)).toBe(false);
  });

  // The launch check runs before NetInfo has reported, so an app opened with no
  // signal always fails one. Burning the window on it would strand the doctor on
  // the old bundle for half an hour after the connection came back.
  it('does not burn the throttle window when the check never got through', () => {
    const state = run(initialOtaState, { type: 'check-started' }, { type: 'check-failed' });
    expect(state).toEqual({ phase: 'idle', lastCheckedAt: null });
    expect(shouldCheckNow(state, AT)).toBe(true);
  });

  it('keeps the previous answer time when a later check fails', () => {
    const state = run(
      initialOtaState,
      ...emptyCheck(AT),
      { type: 'check-started' },
      { type: 'check-failed' }
    );
    expect(state).toEqual({ phase: 'idle', lastCheckedAt: AT });
  });

  // The opposite call from a failed check: the server answered, so the network
  // is up, and re-downloading a whole bundle on every foreground is expensive.
  it('burns the throttle window when a download fails', () => {
    const state = run(
      initialOtaState,
      { type: 'check-started' },
      { type: 'download-started' },
      { type: 'download-failed', at: AT }
    );
    expect(state).toEqual({ phase: 'idle', lastCheckedAt: AT });
    expect(shouldCheckNow(state, AT + 1)).toBe(false);
  });

  // The whole point of the prompt: dismissing is not cancelling. The bundle
  // stays on disk and the next cold start launches on it.
  it('stops prompting once dismissed, and never prompts again on its own', () => {
    const ready = run(
      initialOtaState,
      { type: 'check-started' },
      { type: 'download-started' },
      { type: 'download-finished' }
    );
    const dismissed = otaReducer(ready, { type: 'dismissed' });
    expect(isUpdatePromptVisible(dismissed)).toBe(false);
    expect(isUpdatePromptVisible(otaReducer(dismissed, { type: 'check-settled', at: AT }))).toBe(
      false
    );
  });

  it('ignores a late check-settled arriving after a download began', () => {
    const downloading = run(
      initialOtaState,
      { type: 'check-started' },
      { type: 'download-started' }
    );
    expect(otaReducer(downloading, { type: 'check-settled', at: AT })).toBe(downloading);
  });

  it('ignores a second check-started while one is in flight', () => {
    const checking = otaReducer(initialOtaState, { type: 'check-started' });
    expect(otaReducer(checking, { type: 'check-started' })).toBe(checking);
  });

  it('ignores a stray download-finished with no download in flight', () => {
    expect(otaReducer(initialOtaState, { type: 'download-finished' })).toBe(initialOtaState);
  });

  it('ignores a dismissal when no update is waiting', () => {
    expect(otaReducer(initialOtaState, { type: 'dismissed' })).toBe(initialOtaState);
  });

  it('restarts the cycle from idle after a completed round trip', () => {
    const settled = run(initialOtaState, ...emptyCheck(AT));
    const later = AT + UPDATE_CHECK_THROTTLE_MS;
    expect(run(settled, ...emptyCheck(later))).toEqual({ phase: 'idle', lastCheckedAt: later });
  });
});

describe('shortUpdateId', () => {
  it('takes seven hex characters, ignoring the dashes', () => {
    expect(shortUpdateId('a1b2c3d4-e5f6-7890-abcd-ef1234567890')).toBe('a1b2c3d');
  });

  it('is null when there is no update id', () => {
    expect(shortUpdateId(null)).toBeNull();
    expect(shortUpdateId('')).toBeNull();
  });
});

describe('formatVersionLabel', () => {
  it('shows the bare version for the bundle that shipped in the build', () => {
    expect(formatVersionLabel({ version: '2.5.2', updateId: null, isEmbedded: true })).toBe(
      '2.5.2'
    );
  });

  // expo-updates still reports an updateId for the embedded bundle in some
  // builds, so `isEmbedded` is what decides, not the id's presence.
  it('shows the bare version when the embedded bundle still carries an id', () => {
    expect(
      formatVersionLabel({
        version: '2.5.2',
        updateId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
        isEmbedded: true,
      })
    ).toBe('2.5.2');
  });

  it('names the update once one has been applied', () => {
    expect(
      formatVersionLabel({
        version: '2.5.2',
        updateId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
        isEmbedded: false,
      })
    ).toBe('2.5.2 · update a1b2c3d');
  });
});
