import React, { useCallback, useEffect, useRef } from 'react';
import { Animated, Easing, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { Spacing, makeStyles, useTheme } from '@/constants/theme';

const ICON_SIZE = 22;

/**
 * One-tap light/dark switch for the hero header.
 *
 * It writes an explicit mode, so tapping it leaves 'system' behind — that is the
 * point of a toggle, and `profile/appearance.tsx` is still where 'system' is
 * picked back up.
 *
 * The icon shows the theme you'd GET, not the one you're in, so the button reads
 * as "tap for this". The spin is driven off `isDark` rather than the press, so
 * the two stay in step when the theme is changed from the Appearance screen
 * instead.
 *
 * It sits on the teal hero, which is a dark surface in both themes, hence
 * `textInverse`.
 */
export function ThemeToggleButton() {
  const { Colors, isDark, styles } = useStyles();
  const { setMode } = useTheme();
  const { t } = useTranslation();

  // Seeded from the current theme so the first frame is already settled —
  // mounting must not look like a toggle that just happened.
  const spin = useRef(new Animated.Value(isDark ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(spin, {
      toValue: isDark ? 1 : 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [isDark, spin]);

  const onPress = useCallback(() => {
    setMode(isDark ? 'light' : 'dark');
  }, [isDark, setMode]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });

  return (
    <TouchableOpacity
      onPress={onPress}
      hitSlop={8}
      style={styles.trigger}
      accessibilityRole="switch"
      accessibilityState={{ checked: isDark }}
      accessibilityLabel={t(isDark ? 'appearance.switchToLight' : 'appearance.switchToDark')}
    >
      <Animated.View style={{ transform: [{ rotate }] }}>
        <Ionicons
          name={isDark ? 'sunny-outline' : 'moon-outline'}
          size={ICON_SIZE}
          color={Colors.textInverse}
        />
      </Animated.View>
    </TouchableOpacity>
  );
}

const useStyles = makeStyles(() => ({
  // Matches ProfileMenuButton's trigger, so the two sit evenly in the header row.
  trigger: {
    padding: Spacing.xs,
  },
}));
