import React from 'react';
import { Stack } from 'expo-router';
import { C } from '@/components/ui';

export default function Layout() {
  return <Stack screenOptions={{ title: 'Calendar', headerLargeTitle: true, headerShadowVisible: false, headerLargeTitleShadowVisible: false, headerStyle: { backgroundColor: C.bg }, headerTintColor: C.blue, headerTitleStyle: { color: C.text }, contentStyle: { backgroundColor: C.bg } }} />;
}
