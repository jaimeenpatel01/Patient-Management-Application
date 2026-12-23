import React from 'react';
import { Stack } from 'expo-router';
import { useStackHeaderOptions } from '@/components/ui/ScreenHeader';

export default function ConsultationLayout() {
  return (
    <Stack screenOptions={useStackHeaderOptions()}>
      <Stack.Screen name="[id]" options={{ title: 'Loading...' }} />
      <Stack.Screen name="add" options={{ title: 'Loading...' }} />
    </Stack>
  );
}
