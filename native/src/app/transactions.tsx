import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '@/lib/data';
import { canReview, reviewQueue, userName } from '@shared/ctx.js';
import { TX_TYPES, DATE_LABELS, reviewDaysLeft } from '@shared/txdata.js';
import { fullName, shortDate, dayDiff } from '@shared/lib.js';
import { C, Card, Empty, Pill, Segmented } from '@/components/ui';
import { txProgress, nextDate, relDays } from '@/lib/tx';

export default function Transactions() {
  const { s, account, external, refresh } = useData();
  const reviewer = canReview(account);
  const [tab, setTab] = useState(reviewer && reviewQueue(s, account, external).length ? 'review' : 'open');
  const [pulling, setPulling] = useState(false);
  const txs = (s.transactions || []).filter((t: any) => (tab === 'closed' ? t.status !== 'Open' : t.status === 'Open')).sort((a: any, b: any) => (b.updated || b.created).localeCompare(a.updated || a.created));
  const queue = reviewQueue(s, account, external).sort((a: any, b: any) => a.submittedAt.localeCompare(b.submittedAt));
  const tabs: [string, string][] = [['open', 'Open'], ...(reviewer ? [['review', `Review${queue.length ? ' (' + queue.length + ')' : ''}`] as [string, string]] : []), ['closed', 'Closed']];
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingTop: 8 }} refreshControl={<RefreshControl refreshing={pulling} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
      <Segmented value={tab} onChange={setTab} options={tabs} />
      <View style={{ height: 14 }} />
      {tab === 'review' ? (
        queue.length ? <Card>{queue.map((d: any, i: number) => {
          const tx = (s.transactions || []).find((t: any) => t.id === d.txId); const left = reviewDaysLeft(d.submittedAt);
          return (
            <Pressable key={d.id} onPress={() => router.push({ pathname: '/doc', params: { txId: d.txId, docId: d.id } })} style={({ pressed }) => [st.row, i > 0 && st.sep, pressed && st.pressed]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={st.name}>{d.name}</Text>
                <Text numberOfLines={1} style={st.sub}>{tx?.name} · {d.versions.at(-1)?.by?.name || ''}</Text>
              </View>
              <Text style={[st.when, left <= 2 && { color: C.bad, fontWeight: '600' }]}>{left < 0 ? 'Overdue' : left + ' business days'}</Text>
            </Pressable>
          );
        })}</Card> : <Empty>Nothing waiting on review.</Empty>
      ) : txs.length ? <Card>{txs.map((t: any, i: number) => {
        const p = txProgress(s, t); const c = s.contacts.find((x: any) => x.id === t.contactId); const nd = nextDate(t);
        return (
          <Pressable key={t.id} onPress={() => router.push(`/tx/${t.id}`)} style={({ pressed }) => [st.tx, i > 0 && st.sep, pressed && st.pressed]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text numberOfLines={1} style={[st.name, { flex: 1 }]}>{t.name}</Text>
              <Pill tone={TX_TYPES[t.type]?.side === 'com' ? '' : 'blue'}>{TX_TYPES[t.type]?.name || t.type}</Pill>
            </View>
            <Text numberOfLines={1} style={st.sub}>{[c ? fullName(c) : '', userName(s, t.agentId).split(' ')[0], t.status !== 'Open' ? t.status : ''].filter(Boolean).join(' · ')}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
              <View style={st.bar}><View style={[st.fill, { width: `${p.pct}%`, backgroundColor: p.pct === 100 ? C.good : C.blue }]} /></View>
              <Text style={st.count}>{p.approved}/{p.required}</Text>
            </View>
            <Text style={[st.sub, { marginTop: 4 }]}>
              {[p.waiting && `${p.waiting} waiting on review`, p.fix && `${p.fix} need changes`].filter(Boolean).join(' · ') || (p.complete ? 'File complete' : p.pct === 100 ? 'Required docs approved' : 'Documents')}
              {nd ? <Text style={dayDiff(nd.d + 'T12:00') <= 2 ? { color: C.bad } : undefined}>{'  ·  ' + DATE_LABELS[nd.k] + ' ' + shortDate(nd.d + 'T12:00') + ' (' + relDays(nd.d) + ')'}</Text> : null}
            </Text>
          </Pressable>
        );
      })}</Card> : <Empty>{tab === 'closed' ? 'No closed transactions yet.' : 'No open transactions. Start one from a person’s profile.'}</Empty>}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  tx: { padding: 14 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  pressed: { backgroundColor: '#f4f5f7' },
  name: { fontSize: 16, fontWeight: '600', color: C.text },
  sub: { fontSize: 13.5, color: C.muted, marginTop: 2 },
  when: { fontSize: 13, color: C.muted },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#e8eaee', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  count: { fontSize: 13, color: C.muted, fontVariant: ['tabular-nums'] },
});
