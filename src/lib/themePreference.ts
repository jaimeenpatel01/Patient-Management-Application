import AsyncStorage from '@react-native-async-storage/async-storage';

export const THEME_STORAGE_KEY = 'app_theme';

/** What the user picked. 'system' defers to the OS setting. */
export type ThemeMode = 'light' | 'dark' | 'system';

/** What actually gets rendered, once 'system' has been resolved. */
export type ColorScheme = 'light' | 'dark';

export const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system'];

const FALLBACK_MODE: ThemeMode = 'system';
const FALLBACK_SCHEME: ColorScheme = 'light';

export function isThemeMode(value: string | null | undefined): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

/**
 * Resolves the mode against the OS scheme.
 *
 * `systemScheme` is whatever `Appearance.getColorScheme()` returned, which is
 * null when the platform has no preference — hence the explicit fallback rather
 * than a truthiness check.
 */
export function resolveScheme(
  mode: ThemeMode,
  systemScheme: ColorScheme | null | undefined
): ColorScheme {
  if (mode === 'light' || mode === 'dark') return mode;
  return systemScheme ?? FALLBACK_SCHEME;
}

/** Reads the persisted mode. Never throws — an unreadable store falls back to 'system'. */
export async function loadThemeMode(): Promise<ThemeMode> {
  try {
    const stored = await AsyncStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeMode(stored)) return stored;
  } catch {
    // Ignore storage read errors — fall back below.
  }
  return FALLBACK_MODE;
}

/** Persists the user's choice. Non-fatal on failure: the in-memory change still applies. */
export async function saveThemeMode(mode: ThemeMode): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Non-fatal — the switch still takes effect for this session.
  }
}
