import React from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '@/lib/data';
import { BASE } from '@/lib/api';
import { canReview, reviewQueue } from '@shared/ctx.js';
import { C, Card, Icon } from '@/components/ui';
import { needsMe } from '@/lib/esign';

const SCREENS: [string, string, string][] = [
  ['dash', 'Dashboard', '/dashboard'], ['deal', 'Deals', '/deals'], ['folder', 'Transactions', '/transactions'], ['sign', 'Signings', '/signings'],
  ['chart', 'Reporting', '/reporting'], ['gear', 'Email & phone settings', '/settings'],
];

export default function More() {
  const { s, account, signOut, saving, mode, external } = useData();
  const badge: Record<string, number> = {
    '/transactions': canReview(account) ? reviewQueue(s, account, external).length : (s.docs || []).filter((d: any) => d.status === 'rejected').length,
    '/signings': (s.envelopes || []).filter((e: any) => needsMe(e, account?.email)).length,
  };
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingTop: 4 }}>
      {account && (
        <View style={m.me}>
          <View style={m.av}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 18 }}>{(account.name || account.email)[0].toUpperCase()}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: '600', color: C.text }}>{account.name || account.email}</Text>
            <Text style={{ color: C.dim, fontSize: 13.5 }}>{account.email}{account.company?.name ? ' · ' + account.company.name : ''}</Text>
          </View>
        </View>
      )}
      {mode === 'demo' && <Text style={m.note}>Sample data. Nothing here is saved.</Text>}
      {mode === 'ready' && <Text style={m.note}>{saving === 'saving' ? 'Saving…' : saving === 'error' ? 'Couldn’t save. Retrying…' : 'All changes saved'}</Text>}
      <Card>
        {SCREENS.map(([ic, label, path], i) => (
          <Pressable key={path} onPress={() => router.push(path as any)} style={({ pressed }) => [m.row, i > 0 && m.sep, pressed && { backgroundColor: '#f4f5f7' }]}>
            <Icon name={ic} size={19} color={C.blue} /><Text style={m.rowT}>{label}</Text>
            {badge[path] ? <View style={m.badge}><Text style={m.badgeT}>{badge[path]}</Text></View> : null}
            <Icon name="chevron" size={13} color={C.dim} />
          </Pressable>
        ))}
      </Card>
      <Card>
        <Pressable onPress={() => Linking.openURL(BASE)} style={({ pressed }) => [m.row, pressed && { backgroundColor: '#f4f5f7' }]}>
          <Icon name="safari" size={19} color={C.muted} /><Text style={m.rowT}>Open groundhq.app</Text><Icon name="chevron" size={13} color={C.dim} />
        </Pressable>
      </Card>
      <Card>
        <Pressable onPress={() => Alert.alert('Sign out of Groundwork?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: signOut }])} style={({ pressed }) => [m.row, pressed && { backgroundColor: '#f4f5f7' }]}>
          <Icon name="out" size={19} color={C.bad} /><Text style={[m.rowT, { color: C.bad }]}>{mode === 'demo' ? 'Leave sample data' : 'Sign out'}</Text>
        </Pressable>
      </Card>
    </ScrollView>
  );
}

const m = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 14, padding: 14, marginBottom: 8 },
  av: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  note: { color: C.dim, fontSize: 13, marginLeft: 4, marginBottom: 8 },
  gt: { fontSize: 13, color: C.muted, marginLeft: 4, marginTop: 12, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50, paddingHorizontal: 14 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  rowT: { flex: 1, fontSize: 16.5, color: C.text },
  badge: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeT: { color: '#fff', fontSize: 12.5, fontWeight: '700' },
});
