/**
 * Unit tests for src/lib/themePreference.ts
 *
 * AsyncStorage is a native module, so it is mocked at the module level and
 * backed by a plain in-memory object. Everything under test is pure TS, so no
 * React Native runtime is needed.
 *
 * Tests cover:
 *   isThemeMode    — the stored-value type guard
 *   resolveScheme  — mode + OS scheme → rendered scheme, incl. a null OS scheme
 *   loadThemeMode  — missing, valid, corrupt and throwing storage
 *   saveThemeMode  — round-trip, and that a failed write stays non-fatal
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  THEME_STORAGE_KEY,
  isThemeMode,
  resolveScheme,
  loadThemeMode,
  saveThemeMode,
} from '../themePreference';

// The factory builds its own jest.fn()s so nothing outside is referenced before
// initialization when jest hoists this above the imports.
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn() },
}));

const storage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

let store: Record<string, string> = {};

beforeEach(() => {
  store = {};
  storage.getItem.mockReset();
  storage.setItem.mockReset();
  storage.getItem.mockImplementation(async (key: string) => store[key] ?? null);
  storage.setItem.mockImplementation(async (key: string, value: string) => {
    store[key] = value;
  });
});

describe('isThemeMode', () => {
  it('accepts the three valid modes', () => {
    expect(isThemeMode('light')).toBe(true);
    expect(isThemeMode('dark')).toBe(true);
    expect(isThemeMode('system')).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isThemeMode('Dark')).toBe(false);
    expect(isThemeMode('')).toBe(false);
    expect(isThemeMode(null)).toBe(false);
    expect(isThemeMode(undefined)).toBe(false);
  });
});

describe('resolveScheme', () => {
  it('returns an explicit mode regardless of the system scheme', () => {
    expect(resolveScheme('light', 'dark')).toBe('light');
    expect(resolveScheme('dark', 'light')).toBe('dark');
    expect(resolveScheme('light', null)).toBe('light');
  });

  it('follows the system scheme when mode is system', () => {
    expect(resolveScheme('system', 'dark')).toBe('dark');
    expect(resolveScheme('system', 'light')).toBe('light');
  });

  // Appearance.getColorScheme() returns null when the platform has no preference.
  it('falls back to light when the system scheme is unavailable', () => {
    expect(resolveScheme('system', null)).toBe('light');
    expect(resolveScheme('system', undefined)).toBe('light');
  });
});

describe('loadThemeMode', () => {
  it('defaults to system when nothing is stored', async () => {
    await expect(loadThemeMode()).resolves.toBe('system');
  });

  it('returns a previously stored mode', async () => {
    store[THEME_STORAGE_KEY] = 'dark';
    await expect(loadThemeMode()).resolves.toBe('dark');
  });

  it('ignores a corrupt stored value', async () => {
    store[THEME_STORAGE_KEY] = 'solarized';
    await expect(loadThemeMode()).resolves.toBe('system');
  });

  it('falls back to system when storage throws', async () => {
    storage.getItem.mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(loadThemeMode()).resolves.toBe('system');
  });
});

describe('saveThemeMode', () => {
  it('round-trips through storage', async () => {
    await saveThemeMode('dark');
    expect(storage.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, 'dark');
    await expect(loadThemeMode()).resolves.toBe('dark');
  });

  // A failed write must not break the in-session switch.
  it('swallows storage write errors', async () => {
    storage.setItem.mockRejectedValueOnce(new Error('disk full'));
    await expect(saveThemeMode('light')).resolves.toBeUndefined();
  });
});
