import '@/lib/i18n';

import React, { useEffect, useMemo, useState } from 'react';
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
import { CustomAlert } from '@/components/ui/CustomAlert';
import { Toast } from '@/components/ui/Toast';
import Constants from 'expo-constants';
import { useAuth } from '@/hooks/useAuth';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import AnimatedSplash from '@/components/SplashScreen';
import { UpdateRequiredModal } from '@/components/UpdateRequiredModal';
import { getAppSettings } from '@/services/appSettingsService';
import { isVersionBelow } from '@/lib/version';

// Keep the native splash visible until we're ready to show our JS one.
SplashScreen.preventAutoHideAsync();

// ─── Root navigator ───────────────────────────────────────────────────────────
function RootNavigator() {
  const { session, profile, isLoading, isFirstTimeGoogleSignIn } = useAuth();
  const { Colors } = useTheme();
  const segments = useSegments();
  const router = useRouter();

  React.useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const isResetPasswordFlow =
      inAuthGroup &&
      (segments[1] === 'reset-password' || segments[1] === 'forgot-password');

    if (!session && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (session) {
      const isGoogleUser = session.user.app_metadata?.provider === 'google';
      const isProfileComplete = profile && profile.phone;

      if (isGoogleUser && !isProfileComplete) {
        if (segments[1] !== 'complete-profile') {
          router.replace('/(auth)/complete-profile');
        }
      } else if (inAuthGroup && !isResetPasswordFlow) {
        router.replace('/(tabs)');
      }
    }
  }, [session, profile, isLoading, segments]);

  if (isLoading) {
    return <LoadingScreen message="Loading..." />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        // Paints the scene behind screens during push/pop, which otherwise
        // falls back to react-navigation's light default.
        contentStyle: { backgroundColor: Colors.background },
      }}
    >
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="patient" />
      <Stack.Screen name="consultation" />
      <Stack.Screen name="attendance" />
      <Stack.Screen name="appointment" />
      <Stack.Screen name="payment" />
      <Stack.Screen name="profile" />
    </Stack>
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

    getAppSettings().then(({ data }) => {
      if (data && isVersionBelow(currentVersion, data.minAppVersion)) {
        setUpdateInfo({
          required: true,
          message: data.updateMessage,
          forceUpdate: data.forceUpdate,
          minVersion: data.minAppVersion,
        });
      }
    });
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
  const updateGate = useUpdateGate();

  // Hold the native splash until the stored preference has resolved, so the
  // animated JS splash never paints in the wrong scheme.
  useEffect(() => {
    if (isThemeReady) SplashScreen.hideAsync();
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
                <RootNavigator />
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

        {/* Animated JS splash rendered on top of everything */}
        {showSplash && (
          <AnimatedSplash onFinished={() => setShowSplash(false)} />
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
