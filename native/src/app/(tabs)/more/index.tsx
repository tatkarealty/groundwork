import React from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useData } from '@/lib/data';
import { BASE } from '@/lib/api';
import { C, Card, Icon } from '@/components/ui';

// The rest of Groundwork lives on the website for now; these open it in Safari.
const WEB: [string, string, string][] = [
  ['dash', 'Dashboard', '/#dashboard'], ['deal', 'Deals', '/#deals'], ['folder', 'Transactions', '/#transactions'], ['sign', 'Signings', '/#signatures'],
  ['chart', 'Reporting', '/#reporting'], ['gear', 'Email & phone settings', '/#email'],
];

export default function More() {
  const { account, signOut, saving, mode } = useData();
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
      <Text style={m.gt}>On groundhq.app</Text>
      <Card>
        {WEB.map(([ic, label, path], i) => (
          <Pressable key={path} onPress={() => Linking.openURL(BASE + path)} style={({ pressed }) => [m.row, i > 0 && m.sep, pressed && { backgroundColor: '#f4f5f7' }]}>
            <Icon name={ic} size={19} color={C.blue} /><Text style={m.rowT}>{label}</Text><Icon name="safari" size={15} color={C.dim} />
          </Pressable>
        ))}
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
});
