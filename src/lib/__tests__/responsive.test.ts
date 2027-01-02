import {
  AUTH_MAX_WIDTH,
  CONTENT_MAX_WIDTH,
  FORM_MAX_WIDTH,
  TABLET_MIN_WIDTH,
  TAB_DOCK_ITEM_WIDTH,
  TAB_DOCK_PADDING,
  authColumn,
  breakpointFor,
  contentColumn,
  contentSideGutter,
  formColumn,
  isTabletWidth,
  tabBarSideInset,
} from '../responsive';

/** Phones the app is drawn for, and the tablet widths it now has to survive. */
const PHONES = [320, 360, 390, 412, 430, 448];
const PORTRAIT_TABLETS = [600, 700, 768, 800, 834];
const LANDSCAPE_TABLETS = [1024, 1112, 1280, 1366];

describe('breakpointFor', () => {
  it('classifies phones, portrait tablets and landscape tablets', () => {
    PHONES.forEach((w) => expect(breakpointFor(w)).toBe('phone'));
    PORTRAIT_TABLETS.forEach((w) => expect(breakpointFor(w)).toBe('tablet'));
    LANDSCAPE_TABLETS.forEach((w) => expect(breakpointFor(w)).toBe('wide'));
  });

  it('turns over exactly at sw600dp', () => {
    expect(isTabletWidth(TABLET_MIN_WIDTH - 1)).toBe(false);
    expect(isTabletWidth(TABLET_MIN_WIDTH)).toBe(true);
  });
});

describe('tabBarSideInset', () => {
  const TABS = 5;
  const dockWidth = (w: number) => w - 2 * tabBarSideInset(w, TABS);
  /** What each item gets, since React Navigation lays them out with flex: 1. */
  const itemWidth = (w: number) => (dockWidth(w) - 2 * TAB_DOCK_PADDING) / TABS;

  it('gives every device the same item width once the dock fits', () => {
    [400, 430, ...PORTRAIT_TABLETS, ...LANDSCAPE_TABLETS, 2000].forEach((w) =>
      expect(itemWidth(w)).toBeCloseTo(TAB_DOCK_ITEM_WIDTH)
    );
  });

  it('is the 8% inset on a phone the dock exactly fits', () => {
    // 336 dp of dock in a 400 dp window — the geometry the dock was drawn at.
    expect(tabBarSideInset(400, TABS)).toBeCloseTo(32);
    expect(dockWidth(400)).toBeCloseTo(336);
  });

  it('falls back to the ratio on a phone too narrow for the full dock', () => {
    expect(dockWidth(320)).toBeCloseTo(320 * 0.84);
    expect(itemWidth(320)).toBeLessThan(TAB_DOCK_ITEM_WIDTH);
  });

  it('stops widening the dock instead of spreading the icons out', () => {
    expect(dockWidth(1280)).toBeCloseTo(dockWidth(768));
  });

  it('centres the dock', () => {
    const inset = tabBarSideInset(834, TABS);
    expect(834 - inset - (inset + dockWidth(834))).toBeCloseTo(0);
  });

  it('never goes negative on a very narrow window', () => {
    expect(tabBarSideInset(200, TABS)).toBeGreaterThanOrEqual(0);
  });

  it('follows the tab count', () => {
    expect(834 - 2 * tabBarSideInset(834, 4)).toBeCloseTo(4 * TAB_DOCK_ITEM_WIDTH + 2 * TAB_DOCK_PADDING);
  });
});

describe('the column caps', () => {
  it('leaves phones alone: every cap is wider than any phone', () => {
    const widestPhone = Math.max(...PHONES);
    [AUTH_MAX_WIDTH, FORM_MAX_WIDTH, CONTENT_MAX_WIDTH].forEach((cap) =>
      expect(cap).toBeGreaterThan(widestPhone)
    );
  });

  it('lets a portrait tablet fill its screen rather than letterboxing it', () => {
    // The whole point of the 900 cap: on a portrait tablet it must NOT bite,
    // or content sits stranded in a phone-width column on a large screen.
    PORTRAIT_TABLETS.forEach((w) => expect(w).toBeLessThanOrEqual(CONTENT_MAX_WIDTH));
  });

  it('does cap a landscape tablet', () => {
    LANDSCAPE_TABLETS.forEach((w) => expect(w).toBeGreaterThan(CONTENT_MAX_WIDTH));
  });

  it('narrows by purpose: auth card < form < content', () => {
    expect(AUTH_MAX_WIDTH).toBeLessThan(FORM_MAX_WIDTH);
    expect(FORM_MAX_WIDTH).toBeLessThan(CONTENT_MAX_WIDTH);
  });

  it('centres with a full-width fallback', () => {
    [contentColumn, formColumn, authColumn].forEach((c) => {
      expect(c.width).toBe('100%');
      expect(c.alignSelf).toBe('center');
    });
    expect(contentColumn.maxWidth).toBe(CONTENT_MAX_WIDTH);
    expect(formColumn.maxWidth).toBe(FORM_MAX_WIDTH);
    expect(authColumn.maxWidth).toBe(AUTH_MAX_WIDTH);
  });
});

describe('contentSideGutter', () => {
  it('is zero wherever the content column fills the window', () => {
    [...PHONES, ...PORTRAIT_TABLETS].forEach((w) => expect(contentSideGutter(w)).toBe(0));
  });

  it('matches the margin the centred column leaves on a wide screen', () => {
    expect(contentSideGutter(1280)).toBeCloseTo((1280 - CONTENT_MAX_WIDTH) / 2);
  });
});
