import React, { useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useData } from '@/lib/data';
import { BASE } from '@/lib/api';
import { Button, C } from '@/components/ui';

export default function Login() {
  const { signIn, demo } = useData();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    if (!email.trim() || !pw) { setErr('Enter your email and password.'); return; }
    setBusy(true); setErr('');
    try { await signIn(email, pw); } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.ink }}>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.wrap}>
          <View style={s.brand}>
            <View style={s.logo}>
              <View style={[s.bar, { width: 46, backgroundColor: C.blue }]} />
              <View style={[s.bar, { width: 34, backgroundColor: '#f4f6f8' }]} />
              <View style={[s.bar, { width: 22, backgroundColor: 'rgba(244,246,248,.45)' }]} />
            </View>
            <Text style={s.title}>Groundwork</Text>
          </View>
          <View style={s.card}>
            <Text style={s.h1}>Sign in</Text>
            {!!err && <Text style={s.err}>{err}</Text>}
            <TextInput style={s.input} placeholder="Email" placeholderTextColor={C.dim} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="username" autoComplete="email" returnKeyType="next" />
            <TextInput style={s.input} placeholder="Password" placeholderTextColor={C.dim} value={pw} onChangeText={setPw} secureTextEntry textContentType="password" autoComplete="password" returnKeyType="go" onSubmitEditing={go} />
            <Button title={busy ? 'Signing in…' : 'Sign in'} onPress={go} disabled={busy} style={{ marginTop: 6 }} />
            <Pressable onPress={() => Linking.openURL(BASE + '/forgot')} style={{ alignSelf: 'center', padding: 10 }}><Text style={{ color: C.blueDark, fontSize: 15 }}>Forgot your password?</Text></Pressable>
          </View>
          {(__DEV__ || process.env.EXPO_PUBLIC_DEMO === '1') && <Pressable onPress={demo} style={{ alignSelf: 'center', padding: 12 }}><Text style={{ color: '#8a939c' }}>Try with sample data</Text></Pressable>}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', padding: 20 },
  brand: { alignItems: 'center', marginBottom: 28, gap: 12 },
  logo: { alignItems: 'center', gap: 5 },
  bar: { height: 10, borderRadius: 3 },
  title: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: 0.3 },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 20, gap: 12 },
  h1: { fontSize: 22, fontWeight: '700', color: C.text, marginBottom: 2 },
  err: { backgroundColor: C.badWash, color: C.bad, padding: 10, borderRadius: 10, overflow: 'hidden', fontSize: 14.5 },
  input: { height: 50, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, paddingHorizontal: 14, fontSize: 17, color: C.text, backgroundColor: '#fafbfc' },
});
