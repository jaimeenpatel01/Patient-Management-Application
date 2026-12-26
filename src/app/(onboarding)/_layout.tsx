import React from 'react';
import { Stack } from 'expo-router';

/**
 * Header-less, like `(auth)`.
 *
 * The walkthrough paints its own teal hero full-bleed, so it must not get
 * `ScreenHeader` on top of it. It also sets its own light status bar, which is
 * why there is no `<StatusBar>` here — see the screen itself.
 */
export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="walkthrough" />
    </Stack>
  );
}
