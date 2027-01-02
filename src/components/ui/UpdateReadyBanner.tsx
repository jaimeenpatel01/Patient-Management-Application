/**
 * UpdateReadyBanner.tsx
 *
 * "An update is ready" — the one piece of UI over-the-air updates get.
 *
 * It appears only once a newer JS bundle is already downloaded and sitting on
 * disk, so tapping Restart is instant and cannot fail for want of a
 * connection. Dismissing it does not throw the bundle away: the update applies
 * on the next cold start regardless. That is why this is a card and not a
 * modal — there is nothing here the doctor has to decide, and a consultation
 * in progress outranks a JS patch every time.
 *
 * Contrast `UpdateRequiredModal`, which is the *store* update prompt: that one
 * means the installed native build is too old and can be blocking. The two
 * never show together — see `ThemedRoot` in `src/app/_layout.tsx`.
 *
 * Floats above the content at the bottom of the window, clearing the glass tab
 * dock. On a screen with no dock it simply sits a little higher, which is
 * cheaper than making every screen know about it.
 */

import React, { useEffect, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { BorderRadius, Spacing, Typography, makeStyles } from '@/constants/theme';
import { TAB_BAR_PILL_HEIGHT } from '@/hooks/useTabBarMetrics';
import { useLayout } from '@/hooks/useLayout';

const ENTER_MS = 260;
const EXIT_MS = 180;

/** Clears the floating dock, plus a gap, so the card never sits on the glass. */
const BOTTOM_OFFSET = TAB_BAR_PILL_HEIGHT + Spacing.base;

type UpdateReadyBannerProps = {
  visible: boolean;
  onRestart: () => void;
  onDismiss: () => void;
};

export function UpdateReadyBanner({ visible, onRestart, onDismiss }: UpdateReadyBannerProps) {
  const { Colors, styles } = useStyles();
  const { gutter } = useLayout();

  // The card outlives `visible` by one exit animation, so it can slide away
  // with its content intact rather than vanishing. Same idea as OfflineBanner.
  const [mounted, setMounted] = useState(visible);

  // `useState(() => new Animated.Value(...))[0]`, not
  // `useRef(new Animated.Value(...)).current` — the React Compiler bails out
  // of the whole component on the ref form. See CLAUDE.md.
  const progress = useState(() => new Animated.Value(visible ? 1 : 0))[0];

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(progress, {
        toValue: 1,
        duration: ENTER_MS,
        useNativeDriver: true,
      }).start();
      return;
    }

    Animated.timing(progress, {
      toValue: 0,
      duration: EXIT_MS,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, progress]);

  if (!mounted) return null;

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [BOTTOM_OFFSET + 40, 0],
  });

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { bottom: BOTTOM_OFFSET, left: Spacing.base + gutter, right: Spacing.base + gutter },
        { opacity: progress, transform: [{ translateY }] },
      ]}
    >
      <View style={styles.card} accessibilityLiveRegion="polite">
        <View style={styles.iconCircle}>
          <Ionicons name="arrow-down-circle-outline" size={20} color={Colors.primaryDark} />
        </View>

        <View style={styles.copy}>
          <Text style={styles.title}>Update ready</Text>
          <Text style={styles.subtitle}>Restart to get the latest version.</Text>
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={onDismiss}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Update later"
            style={styles.laterButton}
          >
            <Text style={styles.laterLabel}>Later</Text>
          </Pressable>

          <Pressable
            onPress={onRestart}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Restart now to apply the update"
            style={styles.restartButton}
          >
            <Text style={styles.restartLabel}>Restart</Text>
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles(({ Colors, Shadows }) => ({
  wrapper: {
    position: 'absolute',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.base,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.surfaceElevated,
    // Spread last on purpose: in the dark palette this carries the hairline
    // border that stands in for a shadow, and the card declares no border of
    // its own to be overwritten. See CLAUDE.md, "Dark mode".
    ...Shadows.lg,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryFaded,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  subtitle: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  laterButton: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  laterLabel: {
    fontSize: Typography.sm,
    fontWeight: Typography.medium,
    color: Colors.textSecondary,
  },
  restartButton: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.base,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primaryFill,
  },
  restartLabel: {
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.textInverse,
  },
}));
