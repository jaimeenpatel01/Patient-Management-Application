import { Spacing } from '@/constants/theme';

/** Visual height of the floating glass tab bar's pill, excluding its margin. */
export const TAB_BAR_PILL_HEIGHT = 64;

/**
 * Gap kept between the pill and the bottom of its container. Not the device's
 * bottom safe-area edge: the root layout's SafeAreaView (`src/app/_layout.tsx`,
 * edges `['bottom', 'left', 'right']`) already insets the whole app above the
 * home indicator / gesture bar, so everything inside it — this bar included —
 * is already sitting in safe territory. Adding `insets.bottom` again here
 * double-counted that inset and pushed the bar visibly above the indicator
 * instead of flush with it. 0 means flush; this is the only place to change
 * that.
 */
const TAB_BAR_BOTTOM_GAP = 0;

/**
 * Geometry for the floating glass tab bar (`(tabs)/_layout.tsx`), shared with
 * every tab screen so each one can pad its scroll content to clear the pill.
 *
 * The bar floats with `position: 'absolute'`, so React Navigation reserves no
 * layout space for it — without this, a screen's last row renders underneath
 * the glass. `overlayHeight` is the bottom padding a screen's scrollable
 * content needs to add on top of its own existing padding.
 */
export function useTabBarMetrics() {
  const marginBottom = TAB_BAR_BOTTOM_GAP;
  // Pill height + its floating margin + one more gap, so content clears the
  // glass with breathing room rather than just touching its lower edge.
  const overlayHeight = TAB_BAR_PILL_HEIGHT + marginBottom + Spacing.base;

  return { pillHeight: TAB_BAR_PILL_HEIGHT, marginBottom, overlayHeight };
}
