/**
 * Light and dark colour palettes for PhysioDesk.
 *
 * Both palettes expose exactly the same keys — `ColorPalette` makes a missing or
 * misspelled key a compile error, which is the main safety net for theming.
 *
 * Note: `lightColors` is deliberately NOT `as const`. A const-asserted object
 * types every value as a string *literal*, which would make `darkColors` (with
 * different hex values) fail to typecheck against it.
 */

export const lightColors = {
  // Primary palette
  primary: '#0D9488',
  primaryLight: '#14B8A6',
  primaryDark: '#0F766E',
  primaryDeep: '#115E59',
  // Large filled surfaces that carry textInverse content (primary buttons,
  // FABs, badges). Identical to `primary` here; the dark palette tones it
  // down, because one teal cannot be both a fill behind white and an icon
  // tint on charcoal. See the dark palette's note.
  primaryFill: '#0D9488',
  primaryFaded: 'rgba(13, 148, 136, 0.1)',

  // Background
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceSecondary: '#F1F5F9',
  surfaceElevated: '#FFFFFF',

  // Text
  text: '#0F172A',
  textSecondary: '#475569',
  textTertiary: '#94A3B8',
  textInverse: '#FFFFFF',
  textInverseMuted: 'rgba(255, 255, 255, 0.7)',

  // Borders
  border: '#E2E8F0',
  borderLight: '#F1F5F9',
  borderFocused: '#0D9488',

  // Semantic
  success: '#16A34A',
  successLight: 'rgba(22, 163, 74, 0.1)',
  warning: '#F59E0B',
  warningLight: 'rgba(217, 119, 6, 0.1)',
  warningDeep: '#B45309',
  warningDotOnDark: '#FCD34D',
  warningTextOnDark: '#FDE68A',
  error: '#DC2626',
  errorFill: '#DC2626', // destructive buttons; see primaryFill note
  errorLight: 'rgba(240, 50, 50, 0.17)',
  info: '#2563EB',
  infoLight: 'rgba(37, 99, 235, 0.1)',

  // Status colors
  scheduled: '#2563EB',
  completed: '#16A34A',
  cancelled: '#DC2626',
  noShow: '#D97706',
  pending: '#D97706',
  paid: '#16A34A',

  // Misc
  overlay: 'rgba(0, 0, 0, 0.5)',
  shadow: 'rgba(13, 148, 136, 0.10)',
  disabled: '#CBD5E1',
  tabInactive: '#6D85A5',
  overlayLight: 'rgba(15, 23, 42, 0.4)',
  shadowPrimary: 'rgba(13, 148, 136, 0.3)',
  shadowDanger: 'rgba(220, 38, 38, 0.25)',
  successSurface: '#DCFCE7',
  successBorder: '#BBF7D0',
  dividerOnDark: 'rgba(255, 255, 255, 0.15)',
};

export type ColorPalette = { [K in keyof typeof lightColors]: string };

/**
 * Calm — a comfort-tuned warm-neutral charcoal.
 *
 * Graded for sustained night use rather than maximum legibility. Earlier dark
 * palettes here were tuned the other way (Carbon ran body text at 18:1), and
 * very high luminance contrast is what produces halation — text appearing to
 * glow or smear against a dark ground. Both Material and Apple target lower
 * contrast in dark themes; this palette holds body text at ~14.6:1, keeps the
 * ground off pure black, and desaturates every accent so nothing vibrates.
 *
 * The ground carries a slight warm bias (R >= G > B). That reads calmer than a
 * neutral grey and is deliberately the opposite end from the blue-grey slate
 * this project started with.
 *
 * Three rules govern this table; breaking any of them is a silent bug:
 *
 * 1. Tokens are assigned by ROLE, not by name. `primaryDark` means "the more
 *    prominent teal" (it is the active tab tint), so here it is *lighter* than
 *    `primary`, not darker. Likewise `warningDeep`.
 *
 * 2. The `*OnDark` tokens and `textInverse` do NOT flip. They mean "content
 *    sitting on a dark or teal-filled surface" and are used in both themes.
 *    Inverting them turns every primary button label dark.
 *
 * 3. `primary` is a TINT (icons and text on a dark surface, ~75 sites) and
 *    `primaryFill` is a FILL (buttons, FABs and badges carrying white content,
 *    ~11 sites). They are separate because the two jobs want opposite
 *    lightness. White on `primaryFill` measures 5.23:1 — comfortably past AA,
 *    and better than the light theme's own 3.6:1.
 */
export const darkColors: ColorPalette = {
  // Primary palette — the tint side: bright enough to read on charcoal
  primary: '#35BFA9',
  primaryLight: '#6FDCCB',
  primaryDark: '#4FD0BC', // role: emphasis — lighter here, see rule 1
  primaryDeep: '#0F3F3A', // payments hero card: a large fill, so toned right down
  primaryFill: '#0E7A6C', // rule 3 — white content sits on this at 5.23:1
  primaryFaded: 'rgba(53, 191, 169, 0.13)',

  // Background — off pure black (halation), four gently rising steps
  background: '#050707',
  surface: '#0B1010',
  surfaceSecondary: '#111919',
  surfaceElevated: '#192222',

  // Text — warm off-white, never pure #FFF on the ground
  text: '#E8E4DD',
  textSecondary: '#ABA69D',
  textTertiary: '#7E7A72',
  textInverse: '#FFFFFF', // rule 2 — content on a teal fill
  textInverseMuted: 'rgba(255, 255, 255, 0.72)', // rule 2

  // Borders
  border: '#2A3535',
  borderLight: '#1B2424',
  borderFocused: '#4FD0BC',

  // Semantic — deliberately desaturated; high-chroma accents vibrate on dark
  success: '#4FBF7B',
  successLight: 'rgba(79, 191, 123, 0.14)',
  warning: '#E0A64B',
  warningLight: 'rgba(224, 166, 75, 0.14)',
  warningDeep: '#EFC078', // role: emphasis — lighter here, see rule 1
  warningDotOnDark: '#FCD34D', // rule 2
  warningTextOnDark: '#FDE68A', // rule 2
  error: '#E57373',
  errorFill: '#B04242', // rule 3 — white on the soft `error` tint is only 2.99:1
  errorLight: 'rgba(229, 115, 115, 0.15)',
  info: '#6BA6D6',
  infoLight: 'rgba(107, 166, 214, 0.14)',

  // Status colors
  scheduled: '#6BA6D6',
  completed: '#4FBF7B',
  cancelled: '#E57373',
  noShow: '#E0A64B',
  pending: '#E0A64B',
  paid: '#4FBF7B',

  // Misc
  overlay: 'rgba(0, 0, 0, 0.66)',
  shadow: 'rgba(0, 0, 0, 0.42)',
  disabled: '#2B3636',
  tabInactive: '#8A857D',
  overlayLight: 'rgba(0, 0, 0, 0.55)',
  shadowPrimary: 'rgba(0, 0, 0, 0.45)',
  shadowDanger: 'rgba(0, 0, 0, 0.45)',
  successSurface: '#16351F',
  successBorder: '#245733',
  dividerOnDark: 'rgba(255, 255, 255, 0.14)', // rule 2
};
