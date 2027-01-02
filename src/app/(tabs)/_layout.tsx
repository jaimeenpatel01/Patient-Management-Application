import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';

import { getHeaderTitle } from '@react-navigation/elements';

import { Spacing, makeStyles } from '@/constants/theme';
import { withAlpha } from '@/lib/colorUtils';
import { tabBarSideInset } from '@/lib/responsive';
import { useTabBarMetrics } from '@/hooks/useTabBarMetrics';
import { ProfileMenuButton } from '@/components/ui/ProfileMenu';
import { ThemeToggleButton } from '@/components/ui/ThemeToggleButton';
import { ScreenHeader } from '@/components/ui/ScreenHeader';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

/**
 * The tinted pill behind the active icon. `TAB_DOCK_ITEM_WIDTH` in
 * `@/lib/responsive` is this plus the gap between pills, and is what sizes the
 * whole dock — keep the two in step.
 */
const PILL_WIDTH = 50;
const PILL_HEIGHT = 40;

// Material 3 style: a tinted pill behind the active icon, now with a glass rim.
// Labels are hidden for now — see tabOptions() below — so this is the bar's
// only tab content.
function PillIcon({ name, focused, color }: { name: IoniconName; focused: boolean; color: string }) {
  const { styles } = useStyles();
  return (
    <View style={[styles.pill, focused && styles.pillActive]}>
      <Ionicons name={name} size={24} color={color} />
    </View>
  );
}

export default function TabLayout() {
  const { Colors, isDark, styles } = useStyles();
  const router = useRouter();
  const { pillHeight, marginBottom } = useTabBarMetrics();
  // Width of the dock is computed, not styled: on a tablet the 8% insets below
  // would leave a ~700 dp bar, and since React Navigation gives every item
  // `flex: 1`, that doesn't make the items roomier — it spreads the same five
  // icons across the extra space. Sized from the tab count instead, the dock
  // looks identical on every device.
  const { width: windowWidth } = useWindowDimensions();
  // The five bar tabs. `profile` is `href: null`, so it has no item here.
  const sideInset = tabBarSideInset(windowWidth, 5);

  // The blur's own tint wash — read by `tabBarBackground` below. Kept in the
  // component body (not the cached stylesheet) since BlurView wants a plain
  // colour, not a processed style object.
  const glassTint = withAlpha(Colors.surface, isDark ? 0.42 : 0.55);

  const tabOptions = (title: string, icon: IoniconName, activeIcon: IoniconName) => ({
    title,
    tabBarIcon: ({ focused, color }: { focused: boolean; color: string }) => (
      <PillIcon name={focused ? activeIcon : icon} focused={focused} color={color} />
    ),
  });

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        header: ({ options, route }) => (
          <ScreenHeader
            title={getHeaderTitle(options, route.name)}
            right={options.headerRight?.({ canGoBack: false })}
          />
        ),
        tabBarActiveTintColor: Colors.primaryDark,
        tabBarInactiveTintColor: Colors.tabInactive,
        // Labels hidden for now — icon-only dock. tabOptions() below sets no
        // tabBarLabel, so this suppresses React Navigation's own default
        // text label rather than leaving it to fall back in.
        tabBarShowLabel: false,
        // Floats above the screen (no layout space reserved), so the blur
        // behind it has real scrolled content to blur. Tab screens pad their
        // bottom content for this via useTabBarMetrics().
        tabBarStyle: {
          ...styles.bar,
          start: sideInset,
          end: sideInset,
          height: pillHeight,
          borderRadius: pillHeight / 2,
          bottom: marginBottom,
          // BottomTabBar puts `paddingBottom: insets.bottom` on itself before
          // `tabBarStyle` is merged in (views/BottomTabBar.tsx). That is a
          // double count here for the same reason TAB_BAR_BOTTOM_GAP is 0 —
          // the root SafeAreaView already insets the whole app — and inside a
          // fixed-height pill it doesn't move the dock, it squeezes the items
          // into the top of it, leaving a dead band under the icons on any
          // device with a gesture bar or home indicator.
          paddingBottom: 0,
          paddingTop: 0,
        },
        tabBarBackground: () => (
          <BlurView
            // Remounted per scheme on purpose. The native BlurView captures the
            // window background ONCE, as it attaches, and uses it to clear each
            // blurred frame; ThemeProvider replaces that window background on
            // every theme change (expo-system-ui calls
            // `decorView.setBackgroundColor`). Reusing the view would leave the
            // dock clearing to the previous theme's colour.
            key={isDark ? 'dark' : 'light'}
            tint={isDark ? 'dark' : 'light'}
            intensity={isDark ? 55 : 68}
            experimentalBlurMethod="dimezisBlurView"
            style={[StyleSheet.absoluteFill, { backgroundColor: glassTint }]}
          />
        ),
        tabBarIconStyle: styles.iconSlot,
        tabBarItemStyle: styles.item,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          ...tabOptions('Dashboard', 'grid-outline', 'grid'),
          // The kebab stays rightmost: ProfileMenu's pop-out arrow is positioned
          // from the screen edge and assumes its trigger is the last item.
          headerRight: () => (
            <>
              <ThemeToggleButton />
              <ProfileMenuButton />
            </>
          ),
        }}
      />
      <Tabs.Screen name="patients" options={tabOptions('Patients', 'people-outline', 'people')} />
      <Tabs.Screen
        name="attendance"
        options={tabOptions('Attendance', 'checkmark-circle-outline', 'checkmark-circle')}
      />
      <Tabs.Screen
        name="appointments"
        options={tabOptions('Appointments', 'calendar-outline', 'calendar')}
      />
      <Tabs.Screen name="payments" options={tabOptions('Payments', 'wallet-outline', 'wallet')} />
      {/* Profile opens from the Dashboard avatar, so it's hidden from the bar. */}
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          href: null,
          tabBarStyle: { display: 'none' },
          // Pushed, not switched to, so unlike the other tabs it gets a back arrow.
          header: ({ options, route }) => (
            <ScreenHeader
              title={getHeaderTitle(options, route.name)}
              onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const useStyles = makeStyles(({ Colors, Shadows, isDark }) => ({
  bar: {
    position: 'absolute',
    // The dock's width lives in `start`/`end`, not `left`/`right`/`width`:
    // React Navigation pins the bar with `start: 0, end: 0`, and RN gives
    // `start`/`end` precedence over `left`/`right`, so those are ignored here.
    // Equal values on both sides are what centres it. Both are overridden per
    // window width in `tabBarStyle` above (`tabBarSideInset`), which is what
    // keeps the bar phone-sized on a tablet; these are the phone defaults.
    start: '8%',
    end: '8%',
    backgroundColor: 'transparent',
    overflow: 'hidden',
    ...Shadows.lg,
    // After the spread: `Shadows` declares `borderWidth`/`borderColor` in both
    // themes, so a border set before it would be overwritten.
    borderWidth: 1,
    borderColor: Colors.border,
    // A brighter top edge reads as light catching the rim of the glass.
    borderTopColor: withAlpha(Colors.textInverse, isDark ? 0.22 : 0.55),
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: isDark ? 1 : 0.18,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
  },
  item: {
    paddingHorizontal: 0,
    // The library's own item style is `justifyContent: 'flex-start'` (it
    // expects a label under the icon, and labels are hidden here), which
    // top-aligns the pill inside the item.
    justifyContent: 'center',
  },
  // At least as wide as the pill below. The pill is the icon here, and a pill
  // wider than its slot overflows into the neighbouring item — and on the
  // first and last tab, into the bar's `overflow: 'hidden'` rim.
  iconSlot: {
    width: PILL_WIDTH,
    height: 44,
  },
  pill: {
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: {
    backgroundColor: withAlpha(Colors.primary, isDark ? 0.22 : 0.16),
    borderWidth: 1,
    borderColor: withAlpha(Colors.primary, isDark ? 0.4 : 0.3),
  },
}));
