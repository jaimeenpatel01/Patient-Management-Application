import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { Appearance, Platform, StyleSheet } from 'react-native';
import * as NavigationBar from 'expo-navigation-bar';
import * as SystemUI from 'expo-system-ui';

import { lightColors, darkColors, type ColorPalette } from '@/constants/colors';
import {
  loadThemeMode,
  saveThemeMode,
  resolveScheme,
  type ColorScheme,
  type ThemeMode,
} from '@/lib/themePreference';

// ─── Shadows ──────────────────────────────────────────────────────────────────

export type ShadowSet = ReturnType<typeof makeShadows>;

/**
 * Elevation, derived from the palette.
 *
 * On dark backgrounds shadows are all but invisible, so the dark set also carries
 * a hairline border. Because every consumer either spreads `...Shadows.x` into a
 * style object or passes it as a style-array element, that border reaches all ~70
 * call sites without touching any of them.
 *
 * BOTH sets must declare `borderWidth` and `borderColor`, even though the light
 * one draws no edge. A theme switch may only ever change a style property's
 * VALUE — never add or remove the property itself.
 *
 * Removing it corrupts Android rendering. `overflow: 'hidden'` makes
 * ReactViewGroup.dispatchDraw clip every child to the padding box, and
 * BackgroundStyleApplicator derives that box by insetting the bounds by the
 * view's BorderInsets. The `borderWidth` prop group is declared
 * `defaultFloat = Float.NaN`, so when the property disappears from the style the
 * diff sends null and the view manager writes NaN — not 0 — into those insets.
 * The padding box becomes NaN on every edge, `canvas.clipPath` with a NaN path
 * clips away the entire subtree, and the card is left drawing its background and
 * nothing else. The view never recomputes, so it stays empty until the app is
 * reloaded. Only dark → light hit it, because only that direction drops the key.
 */
function makeShadows(colors: ColorPalette, isDark: boolean) {
  const edge = isDark
    ? { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }
    : { borderWidth: 0, borderColor: 'transparent' };

  const level = (height: number, radius: number, elevation: number) => ({
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height },
    shadowOpacity: 1,
    shadowRadius: radius,
    elevation,
    ...edge,
  });

  return {
    sm: level(2, 8, 2),
    md: level(4, 12, 4),
    lg: level(6, 16, 6),
    xl: level(8, 24, 8),
  };
}

// ─── Theme ────────────────────────────────────────────────────────────────────

export interface Theme {
  Colors: ColorPalette;
  Shadows: ShadowSet;
  scheme: ColorScheme;
  isDark: boolean;
}

const lightTheme: Theme = {
  Colors: lightColors,
  Shadows: makeShadows(lightColors, false),
  scheme: 'light',
  isDark: false,
};

const darkTheme: Theme = {
  Colors: darkColors,
  Shadows: makeShadows(darkColors, true),
  scheme: 'dark',
  isDark: true,
};

/**
 * The two theme objects are stable module singletons — one per scheme, built
 * once. They are what the style factories below are handed, so a factory's
 * output can be cached per scheme rather than per render.
 */
export const themes: Record<ColorScheme, Theme> = { light: lightTheme, dark: darkTheme };

// ─── Appearance override ──────────────────────────────────────────────────────

/**
 * Pushes the choice down to the OS so native surfaces — the iOS keyboard, the
 * native date picker, the share sheet — match the app.
 *
 * Order matters: once an override is set, `Appearance.getColorScheme()` reports
 * the *override* rather than the OS value. Clearing it must therefore happen
 * before the OS scheme is read back, or 'system' gets stuck on whatever was last
 * forced. `applyOverride` always clears first for that reason.
 */
function applyOverride(mode: ThemeMode): ColorScheme | null {
  Appearance.setColorScheme(mode === 'system' ? null : mode);
  return Appearance.getColorScheme() ?? null;
}

// ─── Context ──────────────────────────────────────────────────────────────────

interface ThemeContextValue extends Theme {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  /** False until the stored preference has been read. */
  isThemeReady: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Seeded synchronously so the very first frame is already right for anyone on
  // 'system' — which is the default, and so the common case.
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [systemScheme, setSystemScheme] = useState<ColorScheme | null>(
    () => Appearance.getColorScheme() ?? null
  );
  const [isThemeReady, setIsThemeReady] = useState(false);

  // Load the persisted choice once, then re-apply it to the OS.
  useEffect(() => {
    let cancelled = false;
    loadThemeMode().then((stored) => {
      if (cancelled) return;
      setModeState(stored);
      setSystemScheme(applyOverride(stored));
      setIsThemeReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Follow the OS while in 'system' mode. The listener still fires under an
  // override, so the mode check keeps an explicit choice from being clobbered.
  useEffect(() => {
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      if (mode === 'system') setSystemScheme(colorScheme ?? null);
    });
    return () => sub.remove();
  }, [mode]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    setSystemScheme(applyOverride(next));
    void saveThemeMode(next);
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const scheme = resolveScheme(mode, systemScheme);
    return { ...themes[scheme], mode, setMode, isThemeReady };
  }, [mode, systemScheme, setMode, isThemeReady]);

  // The system bars are outside every React view: under Android's edge-to-edge
  // the gesture/button bar is transparent, so what shows through it is the
  // WINDOW background. `app.json` can only name one static colour for that, so
  // the themed one has to be pushed down here on every change — without this
  // the bar stays light while the app is dark.
  const { background } = value.Colors;
  const { isDark } = value;
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(background);
    if (Platform.OS === 'android') {
      void NavigationBar.setButtonStyleAsync(isDark ? 'light' : 'dark');
    }
  }, [background, isDark]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
}

// ─── Style factories ──────────────────────────────────────────────────────────

/**
 * Builds a per-theme stylesheet.
 *
 * Destructure the argument as `({ Colors, Shadows })` so the style body reads
 * exactly as it did when those were module imports:
 *
 *   const useStyles = makeStyles(({ Colors }) => ({
 *     container: { backgroundColor: Colors.background },
 *   }));
 *
 *   const { styles, Colors } = useStyles();
 *
 * `Colors` comes back alongside `styles` because most components also need it
 * for inline JSX props (`placeholderTextColor`, icon `color`, …) — one hook call
 * covers both.
 *
 * The cache lives outside React and is keyed on the SCHEME, not on whatever
 * `useTheme()` happens to return. The context value is `{ ...themes[scheme],
 * mode, setMode, isThemeReady }`, i.e. a fresh object each time any of those
 * change — keying on it meant every factory re-ran and handed back a new
 * `styles` identity, invalidating the dep arrays that this module tells callers
 * are safe to rely on. Keyed on the scheme, each factory runs at most twice for
 * the life of the process and `styles` is genuinely stable. That matters for
 * styles used inside `renderItem` of a long list.
 */
export function makeStyles<T extends StyleSheet.NamedStyles<T>>(
  factory: (theme: Theme) => T & StyleSheet.NamedStyles<T>
): () => Theme & { styles: T } {
  const cache = new Map<ColorScheme, T>();

  return function useStyles() {
    const theme = useTheme();
    let styles = cache.get(theme.scheme);
    if (!styles) {
      styles = StyleSheet.create(factory(themes[theme.scheme]));
      cache.set(theme.scheme, styles);
    }
    return { ...theme, styles };
  };
}

/**
 * Same caching, for theme-derived objects that `StyleSheet.create` cannot hold —
 * nested `Record` maps like Button's variant table or StatusBadge's status table.
 */
export function makeThemed<T>(factory: (theme: Theme) => T): () => Theme & { themed: T } {
  const cache = new Map<ColorScheme, T>();

  return function useThemed() {
    const theme = useTheme();
    let themed = cache.get(theme.scheme);
    if (!themed) {
      themed = factory(themes[theme.scheme]);
      cache.set(theme.scheme, themed);
    }
    return { ...theme, themed };
  };
}
