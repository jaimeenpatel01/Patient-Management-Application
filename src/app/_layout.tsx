
import React, { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  ThemeProvider as NavigationThemeProvider,
  DarkTheme as NavigationDarkTheme,
  DefaultTheme as NavigationDefaultTheme,
} from '@react-navigation/native';
import * as SplashScreen from 'expo-splash-screen';

import { AuthProvider } from '@/contexts/AuthContext';
import { AlertProvider } from '@/contexts/AlertContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { NetworkProvider } from '@/contexts/NetworkContext';
import { ThemeProvider, useTheme } from '@/contexts/ThemeContext';
import { ConnectionStatusProvider } from '@/contexts/ConnectionStatusContext';
import { OnboardingProvider, useOnboarding } from '@/contexts/OnboardingContext';
import { CustomAlert } from '@/components/ui/CustomAlert';
import { Toast } from '@/components/ui/Toast';
import Constants from 'expo-constants';
import { useAuth } from '@/hooks/useAuth';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import AnimatedSplash from '@/components/SplashScreen';
import { UpdateRequiredModal } from '@/components/UpdateRequiredModal';
import { UpdateReadyBanner } from '@/components/ui/UpdateReadyBanner';
import { useOtaUpdate } from '@/hooks/useOtaUpdate';
import { getAppSettings } from '@/services/appSettingsService';
import { isVersionBelow } from '@/lib/version';

// Keep the native splash visible until we're ready to show our JS one. The
// native splash carries no image — only app.json's splash background colour,
// which matches `Colors.background` in both schemes — so the logo belongs to
// `AnimatedSplash` alone and is never shown twice. See CLAUDE.md.
SplashScreen.preventAutoHideAsync();

// ─── Auth redirects ───────────────────────────────────────────────────────────
// Deliberately a sibling of the navigator rather than the component that renders
// it. `useSegments()` subscribes to the router store, so whoever calls it
// re-renders on EVERY navigation anywhere in the app — including the deep ones,
// since the segment array walks the whole nested state. While this lived in
// RootNavigator, each push and pop re-ran `<Stack>`'s render, which rebuilds
// react-navigation's descriptors for every root route and re-pushes
// `contentStyle` onto the native screens that are still mid-animation. Here the
// re-render costs nothing, because the component paints nothing.
function AuthRedirects() {
  const { session, profile, isLoading } = useAuth();
  const { hasSeen: hasSeenOnboarding, isReady: onboardingReady } = useOnboarding();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    // Waiting on the stored walkthrough flag too, so a first-launch user is
    // never shown the tabs for a frame before the tour replaces them.
    if (isLoading || !onboardingReady) return;

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = segments[0] === '(onboarding)';
    const isResetPasswordFlow =
      inAuthGroup &&
      (segments[1] === 'reset-password' || segments[1] === 'forgot-password');

    if (!session) {
      if (!inAuthGroup) router.replace('/(auth)/login');
      return;
    }

    // Email/password signup collects full name and phone up front. Every OAuth
    // provider skips that form, and none of them reliably hands back a phone
    // number — Apple's ID token carries no name at all past the first-ever
    // authorization, either — so any OAuth user needs the same profile gate.
    const isOAuthUser = session.user.app_metadata?.provider !== 'email';
    const isProfileComplete = profile && profile.phone;

    if (isOAuthUser && !isProfileComplete) {
      if (segments[1] !== 'complete-profile') {
        router.replace('/(auth)/complete-profile');
      }
      return;
    }

    // The walkthrough owns the first launch of a usable account: after the
    // profile gate, before the tabs. The reset-password flow is exempt, or a
    // password reset would be interrupted half way through.
    if (!hasSeenOnboarding && !isResetPasswordFlow) {
      if (!inOnboarding) router.replace('/(onboarding)/walkthrough');
      return;
    }

    if (inOnboarding || (inAuthGroup && !isResetPasswordFlow)) {
      router.replace('/(tabs)');
    }
  }, [session, profile, isLoading, hasSeenOnboarding, onboardingReady, segments, router]);

  return null;
}

// ─── Root navigator ───────────────────────────────────────────────────────────
function RootNavigator() {
  const { isLoading } = useAuth();
  const { Colors } = useTheme();

  // Stable identity matters as much as the values: react-navigation recomputes
  // every screen's options whenever `screenOptions` changes, so an object
  // literal here would hand the native screens a fresh `contentStyle` on each
  // render. Same reasoning as `useStackHeaderOptions()` for the child stacks.
  const screenOptions = useMemo(
    () => ({
      headerShown: false,
      // An opaque transition, on purpose — see `useStackHeaderOptions()`.
      animation: 'slide_from_right' as const,
      // Paints the scene behind screens during push/pop, which otherwise
      // falls back to react-navigation's light default.
      contentStyle: { backgroundColor: Colors.background },
    }),
    [Colors]
  );

  if (isLoading) {
    return <LoadingScreen message="Loading..." />;
  }

  return (
    <>
      <AuthRedirects />
      <Stack screenOptions={screenOptions}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="patient" />
        <Stack.Screen name="consultation" />
        <Stack.Screen name="attendance" />
        <Stack.Screen name="appointment" />
        <Stack.Screen name="payment" />
        <Stack.Screen name="profile" />
      </Stack>
    </>
  );
}

// ─── NetworkProvider bridge (reads userId from AuthContext) ───────────────────
function NetworkProviderWithAuth({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return <NetworkProvider userId={user?.id}>{children}</NetworkProvider>;
}

// ─── Forced update gate ────────────────────────────────────────────────────────
// Runs independent of auth — a stale build should be blocked before login too.
function useUpdateGate() {
  const [updateInfo, setUpdateInfo] = useState<{
    required: boolean;
    message: string | null;
    forceUpdate: boolean;
    minVersion: string | null;
  }>({ required: false, message: null, forceUpdate: false, minVersion: null });
  // A soft prompt can be dismissed for the rest of this app session; it
  // reappears on the next launch as long as min_app_version is still ahead.
  const [dismissed, setDismissed] = useState(false);

  const currentVersion = Constants.expoConfig?.version ?? null;

  useEffect(() => {
    if (!currentVersion) return;

    let cancelled = false;

    const check = () => {
      getAppSettings().then(({ data }) => {
        if (cancelled || !data) return;
        if (!isVersionBelow(currentVersion, data.minAppVersion)) return;

        setUpdateInfo({
          required: true,
          message: data.updateMessage,
          forceUpdate: data.forceUpdate,
          minVersion: data.minAppVersion,
        });
      });
    };

    check();

    // The launch check alone leaves a hole: Android keeps a backgrounded app
    // resident for days, so a doctor who returns to it from the recents list
    // never re-runs this effect and never sees a prompt raised after they last
    // cold-started. Re-check on every foreground.
    //
    // A prompt found this way still respects `dismissed`, so a soft prompt the
    // user already waved away does not reappear mid-session — but a *hard* one
    // shows immediately, because `visible` ignores `dismissed` when
    // forceUpdate is set.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [currentVersion]);

  return {
    visible: updateInfo.required && !(dismissed && !updateInfo.forceUpdate),
    message: updateInfo.message,
    forceUpdate: updateInfo.forceUpdate,
    currentVersion,
    minVersion: updateInfo.minVersion,
    dismiss: () => setDismissed(true),
  };
}

// ─── Themed root ──────────────────────────────────────────────────────────────
// Split out of RootLayout so it can read the theme that RootLayout provides.
function ThemedRoot() {
  const { Colors, isDark, isThemeReady } = useTheme();
  const [showSplash, setShowSplash] = useState(true);
  const [nativeSplashHidden, setNativeSplashHidden] = useState(false);
  const updateGate = useUpdateGate();
  // Over-the-air updates. Entirely separate from `updateGate` above: that one
  // is the Play Store prompt, driven by `min_app_version` in the admin portal,
  // and means the installed NATIVE build is too old. This one only ever swaps
  // the JS bundle. See CLAUDE.md, "OTA updates".
  const ota = useOtaUpdate();

  // Hold the native splash until the stored preference has resolved, so the
  // animated JS splash never paints in the wrong scheme. `AnimatedSplash` is
  // mounted the whole time but idle; releasing it only once `hideAsync()` has
  // settled means its entrance plays from the first frame rather than from
  // wherever it had got to while still covered.
  useEffect(() => {
    if (!isThemeReady) return;

    let cancelled = false;
    SplashScreen.hideAsync()
      // A failure here still leaves the JS splash to take over, so swallow it
      // rather than stranding the app behind a splash that never animates.
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setNativeSplashHidden(true);
      });

    return () => {
      cancelled = true;
    };
  }, [isThemeReady]);

  // react-navigation keeps its own palette, used for the scene background and
  // header defaults. Without this it stays on its light DefaultTheme.
  const navigationTheme = useMemo(() => {
    const base = isDark ? NavigationDarkTheme : NavigationDefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: Colors.primary,
        background: Colors.background,
        card: Colors.surface,
        text: Colors.text,
        border: Colors.border,
      },
    };
  }, [isDark, Colors]);

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <SafeAreaView
        style={{ flex: 1, backgroundColor: Colors.background }}
        edges={['bottom', 'left', 'right']}
      >
        {/* Above the auth-loading branch, so the bar is correct in every state. */}
        <StatusBar style={isDark ? 'light' : 'dark'} />

        <AlertProvider>
          <ToastProvider>
            <AuthProvider>
              <NetworkProviderWithAuth>
                {/* Drives the offline strip in ScreenHeader and the (auth)
                    stack. Inside NetworkProvider, which is what writes the
                    connectivity this reads. */}
                <ConnectionStatusProvider>
                  <OnboardingProvider>
                    <RootNavigator />
                  </OnboardingProvider>
                </ConnectionStatusProvider>
              </NetworkProviderWithAuth>
            </AuthProvider>
            <Toast />
          </ToastProvider>
          <CustomAlert />
        </AlertProvider>

        <UpdateRequiredModal
          visible={updateGate.visible}
          message={updateGate.message}
          forceUpdate={updateGate.forceUpdate}
          currentVersion={updateGate.currentVersion}
          minVersion={updateGate.minVersion}
          onDismiss={updateGate.dismiss}
        />

        {/* Held back while the store prompt or the splash is up: one update
            message at a time, and never over the launch animation. */}
        <UpdateReadyBanner
          visible={ota.visible && !updateGate.visible && !showSplash}
          onRestart={ota.restart}
          onDismiss={ota.dismiss}
        />

        {/* Animated JS splash rendered on top of everything */}
        {showSplash && (
          <AnimatedSplash
            start={nativeSplashHidden}
            onFinished={() => setShowSplash(false)}
          />
        )}
      </SafeAreaView>
    </NavigationThemeProvider>
  );
}

// ─── Root layout ──────────────────────────────────────────────────────────────
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ThemedRoot />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
