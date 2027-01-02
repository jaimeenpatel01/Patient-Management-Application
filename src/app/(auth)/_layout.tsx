import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { useTheme } from '@/constants/theme';
import { OfflineBanner } from '@/components/ui/OfflineBanner';

export default function AuthLayout() {
  const { isDark } = useTheme();

  return (
    <>
      {/* These screens have no teal header, so the bar goes back to following
          the theme after ScreenHeader forced it light. */}
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Signing in, registering and resetting a password all need the network,
          so these are the screens where the strip is a warning rather than a
          status line. There is no header here to hang it under, so it takes the
          status-bar inset itself. */}
      <OfflineBanner insetTop />

      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
        <Stack.Screen name="forgot-password" />
        <Stack.Screen name="reset-password" />
      </Stack>
    </>
  );
}
