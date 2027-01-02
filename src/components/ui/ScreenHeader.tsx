import React, { useMemo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getHeaderTitle } from '@react-navigation/elements';
import type { NativeStackHeaderProps } from '@react-navigation/native-stack';

import { BorderRadius, Spacing, Typography, makeStyles, useTheme } from '@/constants/theme';
import { withAlpha } from '@/lib/colorUtils';
import { OfflineBanner } from '@/components/ui/OfflineBanner';

const ROW_HEIGHT = 40;
const BACK_BUTTON_SIZE = 36;

/**
 * Height of the hero below the status bar. Anything that has to sit under the
 * header without measuring it — the ProfileMenu pop-out — anchors on this.
 */
export const HERO_HEADER_CONTENT_HEIGHT = Spacing.sm + ROW_HEIGHT + Spacing.lg;

type ScreenHeaderProps = {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
};

/**
 * The teal gradient hero used as every screen's header, in place of React
 * Navigation's default bar. It is a dark surface in BOTH themes, so everything
 * on it uses the `textInverse` tokens rather than the theme's own text colours.
 */
export function ScreenHeader({ title, onBack, right }: ScreenHeaderProps) {
  const { Colors, styles } = useStyles();
  const insets = useSafeAreaInsets();

  return (
    <View>
      <LinearGradient
        colors={[Colors.primaryFill, Colors.primaryDeep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.hero, { paddingTop: insets.top }]}
      >
        {/* The hero is dark in both themes, so the root layout's light/dark bar
            setting is wrong over it. */}
        <StatusBar style="light" />

        <View style={styles.row}>
          {onBack ? (
            <TouchableOpacity
              onPress={onBack}
              hitSlop={8}
              style={styles.back}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Ionicons name="arrow-back" size={20} color={Colors.textInverse} />
            </TouchableOpacity>
          ) : null}

          <Text style={[styles.title, onBack ? styles.titleWithBack : null]} numberOfLines={1}>
            {title}
          </Text>

          {right}
        </View>
      </LinearGradient>

      {/* Below the hero's rounded corner, above the screen: it grows the header
          rather than covering anything, so no screen has to know about it. */}
      <OfflineBanner />
    </View>
  );
}

/**
 * Shared header options for Stack navigators across route groups.
 *
 * Memoised because react-navigation recomputes every screen's options when the
 * `screenOptions` identity changes, which shows up as header flicker.
 *
 * `slide_from_right` is a correctness choice, not a taste one. react-native-
 * screens' DEFAULT stack animation on Android below API 33 is a cross-dissolve:
 * `rns_default_enter_in` fades the arriving screen 0 → 1 while
 * `rns_default_enter_out` only fades the leaving one 1 → **0.4** and scales it
 * to 1.15. Both screens are therefore composited on top of each other for the
 * whole 200 ms. On the light palette that reads as a soft zoom, because
 * near-white over near-white is invisible; on the dark palette the outgoing
 * screen's text stays plainly legible through the new one, which is the
 * "ghosting" this replaces. The slide animations are pure translates with no
 * alpha, so a screen is only ever drawn over an opaque neighbour. On iOS
 * react-native-screens maps `slide_from_right` to the native UIKit push.
 */
export function useStackHeaderOptions() {
  const { Colors } = useTheme();

  return useMemo(
    () => ({
      header: ({ options, route, back, navigation }: NativeStackHeaderProps) => (
        <ScreenHeader
          title={getHeaderTitle(options, route.name)}
          onBack={back ? navigation.goBack : undefined}
          right={options.headerRight?.({ tintColor: Colors.textInverse, canGoBack: !!back })}
        />
      ),
      animation: 'slide_from_right' as const,
      contentStyle: { backgroundColor: Colors.background },
    }),
    [Colors]
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  hero: {
    borderBottomLeftRadius: BorderRadius['2xl'],
    borderBottomRightRadius: BorderRadius['2xl'],
  },
  row: {
    height: ROW_HEIGHT,
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  back: {
    width: BACK_BUTTON_SIZE,
    height: BACK_BUTTON_SIZE,
    borderRadius: BorderRadius.full,
    backgroundColor: withAlpha(Colors.textInverse, 0.16),
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: Typography['2xl'],
    fontWeight: Typography.bold,
    letterSpacing: -0.4,
    color: Colors.textInverse,
  },
  // Pushed down a step when a back button shares the row, so a long screen
  // name still fits on one line.
  titleWithBack: {
    fontSize: Typography.xl,
    fontWeight: Typography.semibold,
    letterSpacing: -0.2,
  },
}));
