import { useWindowDimensions } from 'react-native';

import { breakpointFor, contentSideGutter, type Breakpoint } from '@/lib/responsive';

export type Layout = {
  width: number;
  breakpoint: Breakpoint;
  /** 600 dp and up: a portrait tablet, a foldable open, or a large split-screen pane. */
  isTablet: boolean;
  /** 1000 dp and up: a landscape tablet. */
  isWide: boolean;
  /**
   * Empty margin beside the centred content column, 0 unless the window is
   * wider than `CONTENT_MAX_WIDTH`. Add it to the offset of anything
   * absolutely positioned against the window edge (the FABs).
   */
  gutter: number;
};

/**
 * Everything a screen needs to lay itself out for the window it is in.
 *
 * Use `isTablet` to pick a *different arrangement* — two columns of sections,
 * a bigger card, a larger type step — not to scale a phone layout up. The
 * width caps in `@/lib/responsive` handle the scaling part on their own.
 */
export function useLayout(): Layout {
  const { width } = useWindowDimensions();
  const breakpoint = breakpointFor(width);

  return {
    width,
    breakpoint,
    isTablet: breakpoint !== 'phone',
    isWide: breakpoint === 'wide',
    gutter: contentSideGutter(width),
  };
}
