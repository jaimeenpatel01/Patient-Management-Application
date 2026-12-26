import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BorderRadius, Spacing, Typography, makeStyles } from '@/constants/theme';
import { withAlpha } from '@/lib/colorUtils';
import { useOnboarding } from '@/contexts/OnboardingContext';
import { ONBOARDING_SLIDES, ONBOARDING_SLIDE_COUNT } from '@/components/onboarding/slides';

// How far the hero lags the sheet. 1 would pin it to the page, 0 would nail it
// to the screen; 0.4 leaves the hero travelling at 0.6x, which is what reads as
// depth without looking detached.
const PARALLAX = 0.4;

const BUTTON_HEIGHT = Spacing['5xl'];
// Room the sheet must leave below the copy for the fixed footer.
const FOOTER_HEIGHT = Spacing.base + Spacing.lg + BUTTON_HEIGHT + Spacing['2xl'];

// What the tallest hero (the offline queue plus the export card) needs at full
// size. Below a ~740pt screen the hero box is smaller than this, and without
// scaling the cards would spill over the sheet, so they shrink to fit instead.
const HERO_DESIGN_HEIGHT = 310;

export default function OnboardingScreen() {
  const { Colors, Shadows, styles } = useStyles();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { complete } = useOnboarding();

  const scrollRef = useRef<ScrollView>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const [index, setIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  // Entrance: the hero rises first, the copy follows a beat later.
  const heroEnter = useRef(new Animated.Value(0)).current;
  const copyEnter = useRef(new Animated.Value(0)).current;
  const pressScale = useRef(new Animated.Value(1)).current;

  const sheetHeight = Math.round(height * 0.5);
  const heroBoxHeight =
    height - sheetHeight - insets.top - Spacing['2xl'] - Spacing.base;
  const heroScale = Math.min(1, heroBoxHeight / HERO_DESIGN_HEIGHT);
  const isLast = index === ONBOARDING_SLIDE_COUNT - 1;

  // ── reduce motion ──────────────────────────────────────────────────────────
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  // ── entrance ───────────────────────────────────────────────────────────────
  useEffect(() => {
    Animated.parallel([
      Animated.timing(heroEnter, {
        toValue: 1,
        duration: reduceMotion ? 160 : 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(copyEnter, {
        toValue: 1,
        duration: reduceMotion ? 160 : 260,
        delay: reduceMotion ? 0 : 90,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [heroEnter, copyEnter, reduceMotion]);

  // ── hardware back steps back a slide; on the first it does nothing ────────
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index > 0) {
        scrollRef.current?.scrollTo({ x: (index - 1) * width, animated: true });
      }
      return true;
    });
    return () => sub.remove();
  }, [index, width]);

  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: true,
      }),
    [scrollX]
  );

  const handleMomentumEnd = useCallback(
    (e: { nativeEvent: { contentOffset: { x: number } } }) => {
      setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
    },
    [width]
  );

  const handleAdvance = useCallback(() => {
    if (isLast) {
      complete();
      return;
    }
    scrollRef.current?.scrollTo({ x: (index + 1) * width, animated: true });
  }, [isLast, index, width, complete]);

  const pressIn = useCallback(() => {
    Animated.spring(pressScale, {
      toValue: 0.97,
      friction: 6,
      tension: 40,
      useNativeDriver: true,
    }).start();
  }, [pressScale]);

  const pressOut = useCallback(() => {
    Animated.spring(pressScale, {
      toValue: 1,
      friction: 6,
      tension: 40,
      useNativeDriver: true,
    }).start();
  }, [pressScale]);

  const heroLift = heroEnter.interpolate({
    inputRange: [0, 1],
    outputRange: [reduceMotion ? 0 : 24, 0],
  });

  const copyLift = copyEnter.interpolate({
    inputRange: [0, 1],
    outputRange: [reduceMotion ? 0 : 18, 0],
  });

  return (
    <View style={styles.root}>
      {/* The hero is a dark surface, exactly like ScreenHeader's. */}
      <StatusBar style="light" />

      <LinearGradient
        colors={[Colors.primaryFill, Colors.primaryDeep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.gradient}
      />

      {/* Fixed so the rounded corners stay put while the copy slides over. */}
      <View style={[styles.sheet, Shadows.xl, { height: sheetHeight }]} />

      <Animated.ScrollView
        ref={scrollRef as never}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onMomentumScrollEnd={handleMomentumEnd}
        style={styles.pager}
      >
        {ONBOARDING_SLIDES.map((slide, i) => {
          const offset = Animated.subtract(scrollX, i * width);
          const pageOpacity = scrollX.interpolate({
            inputRange: [(i - 1) * width, i * width, (i + 1) * width],
            outputRange: [0, 1, 0],
            extrapolate: 'clamp',
          });

          return (
            <View key={slide.id} style={{ width }}>
              <View style={[styles.heroArea, { paddingTop: insets.top + Spacing['2xl'] }]}>
                <Animated.View
                  style={{
                    opacity: heroEnter,
                    transform: [
                      { translateY: heroLift },
                      { translateX: reduceMotion ? 0 : Animated.multiply(offset, PARALLAX) },
                      { scale: heroScale },
                    ],
                  }}
                >
                  <slide.Hero />
                </Animated.View>
              </View>

              <Animated.View
                style={[
                  styles.copyArea,
                  { height: sheetHeight, paddingBottom: FOOTER_HEIGHT },
                  {
                    opacity: Animated.multiply(pageOpacity, copyEnter),
                    transform: [{ translateY: copyLift }],
                  },
                ]}
              >
                {slide.hasEyebrow ? (
                  <Text style={styles.eyebrow}>{t(`onboarding.${slide.id}.eyebrow`)}</Text>
                ) : null}
                <Text style={[styles.headline, slide.hasEyebrow && styles.headlineSpaced]}>
                  {t(`onboarding.${slide.id}.headline`)}
                </Text>
                <Text style={styles.body}>{t(`onboarding.${slide.id}.body`)}</Text>
              </Animated.View>
            </View>
          );
        })}
      </Animated.ScrollView>

      {/* ── Skip ─────────────────────────────────────────────────────────── */}
      {!isLast ? (
        <Pressable
          onPress={complete}
          hitSlop={8}
          accessibilityRole="button"
          style={[styles.skip, { top: insets.top + Spacing.sm }]}
        >
          <Text style={styles.skipText}>{t('onboarding.skip')}</Text>
        </Pressable>
      ) : null}

      {/* ── Progress + call to action ────────────────────────────────────── */}
      <Animated.View style={[styles.footer, { opacity: copyEnter }]}>
        <View style={styles.progressRow}>
          <View style={styles.progressTrack}>
            {ONBOARDING_SLIDES.map((slide, i) => (
              <View key={slide.id} style={styles.segment}>
                <Animated.View
                  style={[
                    styles.segmentFill,
                    {
                      opacity: scrollX.interpolate({
                        inputRange: [(i - 1) * width, i * width],
                        outputRange: [0, 1],
                        extrapolate: 'clamp',
                      }),
                    },
                  ]}
                />
              </View>
            ))}
          </View>
          <Text style={styles.stepLabel}>
            {t('onboarding.step', { current: index + 1, total: ONBOARDING_SLIDE_COUNT })}
          </Text>
        </View>

        <Animated.View style={{ transform: [{ scale: pressScale }] }}>
          <Pressable
            onPress={handleAdvance}
            onPressIn={pressIn}
            onPressOut={pressOut}
            accessibilityRole="button"
            style={[styles.cta, Shadows.lg]}
          >
            <Text style={styles.ctaText}>
              {isLast ? t('onboarding.getStarted') : t('onboarding.next')}
            </Text>
            <Ionicons name="arrow-forward" size={18} color={Colors.textInverse} />
          </Pressable>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  gradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: BorderRadius['2xl'],
    borderTopRightRadius: BorderRadius['2xl'],
  },
  pager: {
    flex: 1,
  },
  heroArea: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing['2xl'],
    // Backstop for the scale above: nothing from the hero may paint over the
    // sheet, which sits behind the pager and would otherwise show cards on it.
    overflow: 'hidden',
  },
  copyArea: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing['2xl'],
  },
  eyebrow: {
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    letterSpacing: 2,
    color: Colors.primary,
  },
  headline: {
    fontSize: Typography['3xl'],
    fontWeight: Typography.bold,
    lineHeight: Typography['3xl'] * 1.2,
    letterSpacing: -0.9,
    color: Colors.text,
  },
  headlineSpaced: {
    marginTop: Spacing.md,
  },
  body: {
    marginTop: Spacing.base - 2,
    fontSize: Typography.base,
    lineHeight: Typography.base * 1.5,
    color: Colors.textSecondary,
  },
  skip: {
    position: 'absolute',
    right: Spacing.base + 2,
    paddingVertical: Spacing.sm - 1,
    paddingHorizontal: Spacing.base - 1,
    borderRadius: BorderRadius.full,
    backgroundColor: withAlpha(Colors.textInverse, 0.16),
  },
  skipText: {
    fontSize: Typography.sm - 1,
    fontWeight: Typography.medium,
    color: Colors.textInverse,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing['2xl'] - 2,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md - 1,
    marginBottom: Spacing.lg,
  },
  progressTrack: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    overflow: 'hidden',
  },
  segmentFill: {
    flex: 1,
    borderRadius: 2,
    backgroundColor: Colors.primary,
  },
  stepLabel: {
    fontSize: Typography.xs - 1,
    fontWeight: Typography.medium,
    letterSpacing: 0.6,
    color: Colors.textTertiary,
  },
  cta: {
    height: BUTTON_HEIGHT,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.primaryFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm + 1,
  },
  ctaText: {
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    letterSpacing: 0.1,
    color: Colors.textInverse,
  },
}));
