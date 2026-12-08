// The deal pipeline: buyers and sellers, grouped by stage. Tap a deal to edit or move it.
import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { useData } from '@/lib/data';
import { userName, allDeals, gciOf } from '@shared/ctx.js';
import { PIPELINES, fullName, money, shortDate, dayDiff } from '@shared/lib.js';
import { C, Card, Chip, Icon, Segmented } from '@/components/ui';

const sum = (a: any[], f: (d: any) => number) => a.reduce((t, d) => t + f(d), 0);

export default function Deals() {
  const { s, refresh } = useData();
  const [pipe, setPipe] = useState('buyers');
  const [who, setWho] = useState('');
  const [pulling, setPulling] = useState(false);
  const every = allDeals(s);
  const deals = every.filter((d: any) => d.pipeline === pipe && (!who || d.agentId === who));
  const open = deals.filter((d: any) => d.stage !== 'Closed');
  return (
    <>
      <Stack.Screen options={{ headerRight: () => <Pressable onPress={() => router.push({ pathname: '/deal', params: { pipeline: pipe } })} hitSlop={10} accessibilityLabel="Add deal"><Icon name="plus" size={22} color={C.blue} /></Pressable> }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={pulling} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
        <Segmented value={pipe} onChange={setPipe} options={Object.entries(PIPELINES).map(([k, p]) => [k, `${p.name} ${every.filter((d: any) => d.pipeline === k && d.stage !== 'Closed').length}`] as [string, string])} />
        {s.users.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }} contentContainerStyle={{ gap: 8 }}>
          <Chip label="All agents" on={!who} onPress={() => setWho('')} />
          {s.users.map((u: any) => <Chip key={u.id} label={u.name.split(' ')[0]} on={who === u.id} onPress={() => setWho(u.id)} />)}
        </ScrollView>}
        <Text style={st.total}>Open: <Text style={st.b}>{money(sum(open, (d) => d.price || 0))}</Text> · <Text style={st.b}>{money(sum(open, gciOf))}</Text> GCI</Text>
        {PIPELINES[pipe].stages.map((stage) => {
          const col = deals.filter((d: any) => d.stage === stage).sort((a: any, b: any) => (b.stageSince || '').localeCompare(a.stageSince || ''));
          return (
            <View key={stage}>
              <View style={st.colH}>
                <Text style={st.colT}>{stage} <Text style={{ color: C.dim }}>{col.length}</Text></Text>
                <Text style={st.colM}>{money(sum(col, (d) => d.price || 0))} · {money(sum(col, gciOf))} GCI</Text>
              </View>
              <Card>
                {col.length ? col.map((d: any, i: number) => {
                  const c = s.contacts.find((x: any) => x.id === d.contactId); const days = -dayDiff(d.stageSince);
                  return (
                    <Pressable key={d.id} onPress={() => (d.virtual ? router.push(`/tx/${d.txId}`) : router.push({ pathname: '/deal', params: { id: d.id } }))} style={({ pressed }) => [st.row, i > 0 && st.sep, pressed && { backgroundColor: '#f4f5f7' }]}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>{d.txId && <Icon name="folder" size={13} color={C.blue} />}<Text style={st.name} numberOfLines={1}>{d.name}</Text></View>
                        <Text style={st.sub} numberOfLines={1}>{c ? fullName(c) : 'No person'} · {userName(s, d.agentId).split(' ')[0]}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={st.price}>{money(d.price)}</Text>
                        <Text style={[st.sub, d.closeDate && stage !== 'Closed' && { color: C.blueDark }]}>{d.closeDate ? (stage === 'Closed' ? 'Closed ' : 'Close ') + shortDate(d.closeDate) : days <= 0 ? 'Moved today' : days + 'd in stage'}</Text>
                      </View>
                    </Pressable>
                  );
                }) : <Text style={st.empty}>No deals</Text>}
              </Card>
            </View>
          );
        })}
        <Text style={st.note}>Deals with a transaction file take their price, commission, close date and stage from the file. Moving a deal updates the person’s stage too.</Text>
      </ScrollView>
    </>
  );
}

const st = StyleSheet.create({
  total: { color: C.muted, fontSize: 13.5, marginTop: 12 },
  b: { color: C.text, fontWeight: '700' },
  colH: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 18, marginBottom: 8, marginHorizontal: 4 },
  colT: { fontSize: 13, fontWeight: '700', color: C.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  colM: { fontSize: 12.5, color: C.dim },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  name: { fontSize: 15.5, fontWeight: '600', color: C.text, flexShrink: 1 },
  sub: { fontSize: 13, color: C.dim, marginTop: 1 },
  price: { fontSize: 15, fontWeight: '600', color: C.text },
  empty: { color: C.dim, padding: 14, fontSize: 14 },
  note: { color: C.dim, fontSize: 12.5, marginTop: 8, paddingHorizontal: 4 },
});
