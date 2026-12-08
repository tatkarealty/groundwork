// Signings: every e-signature request, by folder, like the website's Manage view.
import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useData } from '@/lib/data';
import { BASE } from '@/lib/api';
import { fullName, shortDate } from '@shared/lib.js';
import { C, Card, Chip, Empty, Icon } from '@/components/ui';
import { SIG_FOLDERS, lastAt, statusOf } from '@/lib/esign';

const TONE: Record<string, [string, string]> = { warn: [C.warnWash, C.warn], blue: [C.blueWash, C.blue], good: [C.goodWash, C.good], bad: [C.badWash, C.bad], '': ['#eef0f2', C.dim] };
const EMPTY: Record<string, string> = { action: 'Nothing needs your signature.', waiting: 'Nobody is waiting to sign.', tofile: 'Every signed copy has been filed.', completed: 'No completed requests yet.', closed: 'Nothing voided or declined.', all: 'No signing requests yet.' };

export default function Signings() {
  const { s, account, refresh } = useData();
  const envs = s.envelopes || [];
  const count = (k: string) => envs.filter((e: any) => SIG_FOLDERS.find((f) => f[0] === k)![2](e, account?.email)).length;
  const [folder, setFolder] = useState(() => (count('action') ? 'action' : count('waiting') ? 'waiting' : 'all'));
  const [pulling, setPulling] = useState(false);
  const test = SIG_FOLDERS.find((f) => f[0] === folder)![2];
  const list = envs.filter((e: any) => test(e, account?.email)).sort((a: any, b: any) => lastAt(b).localeCompare(lastAt(a)));
  return (
    <>
      <Stack.Screen options={{ headerRight: () => <Pressable onPress={() => WebBrowser.openBrowserAsync(BASE + '/#signatures')} hitSlop={10} accessibilityLabel="New signing request on groundhq.app"><Icon name="plus" size={22} color={C.blue} /></Pressable> }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={pulling} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 14 }}>
          {SIG_FOLDERS.map(([k, l]) => <Chip key={k} label={l} on={folder === k} count={['action', 'waiting', 'tofile'].includes(k) ? count(k) : undefined} onPress={() => setFolder(k)} />)}
        </ScrollView>
        {list.length ? <Card>{list.map((e: any, i: number) => {
          const st = statusOf(e, account?.email); const [bg, fg] = TONE[st.tone];
          const c = e.contactId ? s.contacts.find((x: any) => x.id === e.contactId) : null;
          return (
            <Pressable key={e.id} onPress={() => router.push(`/signing/${e.id}`)} style={({ pressed }) => [ss.row, i > 0 && ss.sep, pressed && { backgroundColor: '#f4f5f7' }]}>
              <View style={[ss.ic, { backgroundColor: bg }]}><Icon name={st.icon} size={15} color={fg} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={ss.name} numberOfLines={1}>{e.name}</Text>
                <Text style={[ss.sub, { color: st.tone === 'warn' ? C.warn : C.muted }]} numberOfLines={1}>{st.label} · {st.sub}</Text>
                <Text style={ss.sub} numberOfLines={1}>To {e.signers.map((x: any) => x.name).join(', ')}{c && !e.signers.some((x: any) => x.name === fullName(c)) ? ' · ' + fullName(c) : ''}</Text>
              </View>
              <Text style={ss.when}>{shortDate(lastAt(e))}</Text>
            </Pressable>
          );
        })}</Card> : <Empty>{EMPTY[folder]}</Empty>}
        <Text style={ss.note}>To send a new request, tap + . Placing signature fields works best on groundhq.app on a computer.</Text>
      </ScrollView>
    </>
  );
}

const ss = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  ic: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15.5, fontWeight: '600', color: C.text },
  sub: { fontSize: 13, color: C.dim, marginTop: 1 },
  when: { fontSize: 13, color: C.dim, alignSelf: 'flex-start', marginTop: 2 },
  note: { color: C.dim, fontSize: 12.5, marginTop: 8, paddingHorizontal: 4 },
});
