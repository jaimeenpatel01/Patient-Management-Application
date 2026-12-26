import React from 'react';
import { Stack } from 'expo-router';
import { useStackHeaderOptions } from '@/components/ui/ScreenHeader';

export default function PatientLayout() {
  return (
    <Stack screenOptions={useStackHeaderOptions()}>
      <Stack.Screen name="[id]/index" options={{ title: 'Loading...' }} />
      <Stack.Screen name="[id]/consultations" options={{ title: 'Loading...' }} />
      <Stack.Screen name="[id]/documents" options={{ title: 'Loading...' }} />
      <Stack.Screen name="add" options={{ title: 'Add Patient' }} />
      <Stack.Screen name="edit/[id]" options={{ title: 'Loading...' }} />
      <Stack.Screen name="summary/[id]" options={{ title: 'Loading...' }} />
    </Stack>
  );
}
