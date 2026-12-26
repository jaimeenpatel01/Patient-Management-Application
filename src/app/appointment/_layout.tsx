import React from 'react';
import { Stack } from 'expo-router';
import { useStackHeaderOptions } from '@/components/ui/ScreenHeader';

export default function AppointmentLayout() {
  return <Stack screenOptions={useStackHeaderOptions()} />;
}
