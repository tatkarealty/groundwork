import React, { useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Stack, router, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useData } from '@/lib/data';
import { Button, C, Toast } from '@/components/ui';
import { watchCallReturns } from '@/lib/actions';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Root() {
  return <Gate />;
}

function Gate() {
  const { mode, error, refresh, toastMsg, signOut } = useData();
  useEffect(() => { if (mode !== 'checking') SplashScreen.hideAsync().catch(() => {}); }, [mode]);
  useEffect(() => watchCallReturns(), []);
  // Move between the sign-in screen and the app when the session starts or ends.
  const segments = useSegments() as string[];
  const signedIn = mode === 'ready' || mode === 'demo';
  useEffect(() => {
    if (mode === 'checking' || mode === 'loading' || mode === 'error') return;
    const onLogin = segments[0] === 'login';
    if (signedIn && onLogin) router.replace('/people');
    if (!signedIn && !onLogin) router.replace('/login');
  }, [signedIn, mode, segments[0]]);
  if (mode === 'checking') return null;
  if (mode === 'loading') return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}><ActivityIndicator color={C.blue} /><Text style={{ marginTop: 12, color: C.muted }}>Loading your data…</Text></View>;
  if (mode === 'error') return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: C.bg, gap: 16 }}>
      <Text style={{ fontSize: 18, fontWeight: '700', color: C.text }}>Can’t reach Groundwork</Text>
      <Text style={{ color: C.muted, textAlign: 'center' }}>{error}</Text>
      <Button title="Try again" onPress={refresh} style={{ alignSelf: 'stretch' }} />
      <Button title="Sign out" kind="secondary" onPress={signOut} style={{ alignSelf: 'stretch' }} />
    </View>
  );
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerTintColor: C.blue, headerTitleStyle: { color: C.text }, contentStyle: { backgroundColor: C.bg }, headerBackButtonDisplayMode: 'minimal' }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="person/[id]" options={{ title: '' }} />
          <Stack.Screen name="chat/[id]" options={{ title: '' }} />
          <Stack.Screen name="compose" options={{ presentation: 'modal' }} />
          <Stack.Screen name="log-call" options={{ presentation: 'modal', title: 'Log call' }} />
          <Stack.Screen name="new-person" options={{ presentation: 'modal', title: 'New person' }} />
          <Stack.Screen name="task" options={{ presentation: 'modal', title: 'Task' }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
      <Toast msg={toastMsg} />
    </>
  );
}
