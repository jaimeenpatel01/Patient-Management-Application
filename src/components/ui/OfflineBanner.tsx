/**
 * OfflineBanner.tsx
 *
 * The connectivity status strip: a full-width line that slides in under the
 * teal hero, pushes the screen down rather than covering it, and leaves on its
 * own once everything has synced.
 *
 * It reports three things — see `@/lib/connectionBanner` for the state machine
 * and for why nothing appears during a short Wi-Fi → mobile handoff.
 *
 * Deliberately *not* a toast: the app keeps working offline (patients, visits,
 * appointments, payments and consultations all read from cache and queue their
 * writes), so this is a status line, not an error. It stays for as long as the
 * state it describes, and never needs dismissing.
 *
 * Mounted inside `ScreenHeader`, so every headered screen gets it from one
 * place, and separately in the `(auth)` stack, which has no header and whose
 * screens genuinely cannot work without a connection.
 */

import React, { useEffect, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing, Typography, makeStyles, makeThemed } from '@/constants/theme';
import { useConnectionStatus } from '@/contexts/ConnectionStatusContext';
import { BannerContent, BannerTone, describeBanner } from '@/lib/connectionBanner';

/**
 * Fixed rather than measured: the strip holds one line of `xs` text, and
 * animating a measured height means re-laying out the whole screen on every
 * frame of the entrance.
 */
const BANNER_HEIGHT = 30;

const ENTER_MS = 220;
const EXIT_MS = 160;

type ToneStyle = {
  background: string;
  foreground: string;
  icon: keyof typeof Ionicons.glyphMap;
};

const useToneConfig = makeThemed(({ Colors }) => ({
  TONES: {
    warning: {
      background: Colors.warningLight,
      foreground: Colors.warningDeep,
      icon: 'cloud-offline-outline',
    },
    info: {
      background: Colors.infoLight,
      foreground: Colors.info,
      icon: 'sync-outline',
    },
    success: {
      background: Colors.successLight,
      foreground: Colors.success,
      icon: 'checkmark-circle-outline',
    },
  } as Record<BannerTone, ToneStyle>,
}));

type OfflineBannerProps = {
  /**
   * Pad the top by the status-bar inset. For the `(auth)` stack, where the
   * strip is the topmost thing on screen; under `ScreenHeader` the hero has
   * already taken the inset.
   */
  insetTop?: boolean;
};

export function OfflineBanner({ insetTop = false }: OfflineBannerProps) {
  const { styles } = useStyles();
  const {
    themed: { TONES },
  } = useToneConfig();
  const insets = useSafeAreaInsets();
  const state = useConnectionStatus();

  const next = describeBanner(state);

  // RN's `height` is the border box, so on the auth stack — where the strip is
  // the topmost thing on screen — the status-bar inset has to be part of the
  // value being animated, or the padding eats the row instead of lifting it.
  const openHeight = BANNER_HEIGHT + (insetTop ? insets.top : 0);

  // The content outlives the state by one exit animation, so the strip can
  // animate out with its own words still in it instead of blanking first.
  const [shown, setShown] = useState<BannerContent | null>(next);
  const height = useState(() => new Animated.Value(next ? openHeight : 0))[0];

  const phase = state.phase;
  const pendingCount = state.pendingCount;

  useEffect(() => {
    const content = describeBanner({ phase, pendingCount });

    if (content) {
      setShown(content);
      Animated.timing(height, {
        toValue: openHeight,
        duration: ENTER_MS,
        // Height is a layout property; the native driver cannot animate it.
        useNativeDriver: false,
      }).start();
      return;
    }

    Animated.timing(height, {
      toValue: 0,
      duration: EXIT_MS,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) setShown(null);
    });
  }, [phase, pendingCount, openHeight, height]);

  if (!shown) return null;

  const tone = TONES[shown.tone];

  return (
    <Animated.View
      style={[
        styles.container,
        { height, backgroundColor: tone.background },
        insetTop ? { paddingTop: insets.top } : null,
      ]}
      accessibilityLiveRegion="polite"
      accessible
      accessibilityLabel={shown.detail ? `${shown.title}, ${shown.detail}` : shown.title}
    >
      <View style={styles.row}>
        <Ionicons name={tone.icon} size={14} color={tone.foreground} />
        <Text style={[styles.title, { color: tone.foreground }]} numberOfLines={1}>
          {shown.title}
          {shown.detail ? <Text style={styles.detail}> · {shown.detail}</Text> : null}
        </Text>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  container: {
    overflow: 'hidden',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  row: {
    height: BANNER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  title: {
    flexShrink: 1,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
  },
  detail: {
    fontWeight: Typography.regular,
  },
}));
