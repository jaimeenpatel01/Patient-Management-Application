/**
 * Design tokens for PhysioDesk.
 * Healthcare-professional palette with teal primary.
 *
 * Typography, Spacing and BorderRadius are theme-invariant and stay plain
 * static exports. Colours and elevation are theme-dependent and come from
 * `useTheme()` / `makeStyles()` — see src/contexts/ThemeContext.tsx.
 */

export { useTheme, makeStyles, makeThemed } from '@/contexts/ThemeContext';
export type { Theme } from '@/contexts/ThemeContext';
export type { ColorPalette } from './colors';

export const Typography = {
  // Font sizes
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 30,

  // Font weights
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,

  // Line heights
  tight: 1.25,
  normal: 1.5,
  relaxed: 1.75,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
  '4xl': 48,
  '5xl': 56,
  '6xl': 64,
} as const;

export const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 9999,
} as const;
