/**
 * Layout rules for screens wider than a phone (tablets, foldables, Android
 * split-screen).
 *
 * The app was drawn for a 360–430 dp phone. Two things go wrong on a 600 dp+
 * window if nothing here is applied:
 *
 * - **Stretching.** A form input or a reading column that spans 1000 dp is
 *   unusable, and the floating tab dock is pinned with percentage insets, so
 *   it grows with the window until its five icons are marooned across it.
 * - **Letterboxing.** The opposite mistake, and the one that actually reads as
 *   "this app doesn't support tablets": pinning everything to a phone-width
 *   column leaves the content stranded in the middle of a large empty screen.
 *
 * So the caps below are deliberately *generous* — a portrait tablet (~768 dp)
 * falls under `CONTENT_MAX_WIDTH` and therefore fills its screen edge to edge,
 * exactly like a phone does. The caps only bite on a landscape tablet, where a
 * centred column is the right answer rather than a 1280 dp line of text. What
 * makes the tablet look designed rather than scaled is the breakpoint work on
 * top of that: see `useLayout()` and the dashboard's two-column sections.
 *
 * Nothing here changes a phone: every cap is above any phone width.
 */

/** Android's own `sw600dp` boundary: the narrowest "tablet" resource bucket. */
export const TABLET_MIN_WIDTH = 600;

/** Landscape tablets and desktop-sized windows, where a single column stops working. */
export const WIDE_MIN_WIDTH = 1000;

/**
 * Lists, the dashboard and detail screens. Above a portrait tablet, so those
 * screens use the full width of one; it only bites in landscape.
 */
export const CONTENT_MAX_WIDTH = 900;

/** Forms and prose. A text input past this is harder to scan, not easier. */
export const FORM_MAX_WIDTH = 640;

/** The sign-in / sign-up card, which reads best as a card, not a page. */
export const AUTH_MAX_WIDTH = 480;

/**
 * Width one tab occupies in the floating dock: the 50 dp active pill plus the
 * breathing room around it. The dock is sized from this and the number of
 * tabs, because React Navigation lays the items out with `flex: 1` — they
 * divide up whatever width the bar has, so a bar that is wider than its
 * contents doesn't get roomier items, it gets the same icons drifting apart.
 */
export const TAB_DOCK_ITEM_WIDTH = 64;

/** Horizontal padding inside the dock, matching `Spacing.sm` on each side. */
export const TAB_DOCK_PADDING = 8;

/**
 * Fraction of the window left free on each side of the dock. Kept from the
 * original `start: '8%' / end: '8%'` styling, and still what decides the dock
 * on a narrow phone, where the content width doesn't fit.
 */
export const TAB_BAR_SIDE_RATIO = 0.08;

/**
 * Width the dock wants for `tabCount` tabs — what makes the icons sit at one
 * constant spacing on every device instead of spreading out with the window.
 */
export function tabDockContentWidth(tabCount: number): number {
  return tabCount * TAB_DOCK_ITEM_WIDTH + 2 * TAB_DOCK_PADDING;
}

export type Breakpoint = 'phone' | 'tablet' | 'wide';

export function breakpointFor(windowWidth: number): Breakpoint {
  if (windowWidth >= WIDE_MIN_WIDTH) return 'wide';
  if (windowWidth >= TABLET_MIN_WIDTH) return 'tablet';
  return 'phone';
}

export function isTabletWidth(windowWidth: number): boolean {
  return windowWidth >= TABLET_MIN_WIDTH;
}

/**
 * Inset for BOTH sides of the floating tab bar, in px.
 *
 * React Navigation pins the bar with `start: 0, end: 0`, and RN gives
 * `start`/`end` precedence over `left`/`right`/`width` — so the dock's width
 * can only be set by making these two equal and large enough, never by a
 * `width` or `maxWidth` declaration. Equal values are also what centres it.
 *
 * The dock takes the NARROWER of its content width and the 8% inset: it is a
 * floating dock, not a bar, so once the window is wider than its contents
 * there is nothing to gain by growing — the items are `flex: 1` and would just
 * spread the same five icons over more space. Below that (a narrow phone) the
 * ratio still rules, and the items share what there is.
 */
export function tabBarSideInset(windowWidth: number, tabCount: number): number {
  const byRatio = windowWidth * (1 - 2 * TAB_BAR_SIDE_RATIO);
  const dockWidth = Math.min(byRatio, tabDockContentWidth(tabCount));
  return Math.max((windowWidth - dockWidth) / 2, 0);
}

/**
 * Empty space on ONE side of a `contentColumn` block, in px. Zero on a phone
 * and on a portrait tablet, where the column fills the window.
 *
 * Anything positioned against the window edge rather than laid out in the flow
 * — the floating action buttons — adds this to its own offset so it stays on
 * the corner of the content, not adrift in the margin.
 */
export function contentSideGutter(windowWidth: number): number {
  return Math.max(0, (windowWidth - CONTENT_MAX_WIDTH) / 2);
}

const column = (maxWidth: number) =>
  ({ width: '100%', maxWidth, alignSelf: 'center' }) as const;

/**
 * Cap + centre for a screen's main column. Spread into the scroll
 * `contentContainerStyle` and into any chrome beside the scroll view (search
 * bars, filter rows, sticky footers) so the screen lines up on one column.
 *
 * Keep it **off** the screen's root `container`, which stays full width to
 * paint the background.
 */
export const contentColumn = column(CONTENT_MAX_WIDTH);

/** `contentColumn` for a form or a page of prose. */
export const formColumn = column(FORM_MAX_WIDTH);

/** `contentColumn` for the auth screens' card. */
export const authColumn = column(AUTH_MAX_WIDTH);
