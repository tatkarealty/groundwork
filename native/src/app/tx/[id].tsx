import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '@/lib/data';
import { userName } from '@shared/ctx.js';
import { TX_TYPES, DATE_LABELS, DOC_STATUS } from '@shared/txdata.js';
import { fullName, shortDate, dayDiff, moneyFull, phoneFmt } from '@shared/lib.js';
import { C, Card, Empty, Icon, Pill, SectionTitle } from '@/components/ui';
import { txDocs, txProgress, relDays, webTx } from '@/lib/tx';

export default function TxFile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s } = useData();
  const tx = (s.transactions || []).find((t: any) => t.id === id);
  if (!tx) return <><Stack.Screen options={{ title: 'Transaction' }} /><Empty>This transaction isn’t available.</Empty></>;
  const cfg = TX_TYPES[tx.type];
  const c = s.contacts.find((x: any) => x.id === tx.contactId);
  const docs = txDocs(s, tx.id);
  const p = txProgress(s, tx);
  const others = docs.filter((d: any) => d.item === 'other' || !cfg?.items.some((i) => i.key === d.item));
  const d = tx.details || {};
  return (
    <>
      <Stack.Screen options={{ title: tx.name }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <Card style={{ padding: 14, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Pill tone={cfg?.side === 'com' ? '' : 'blue'}>{cfg?.name || tx.type}</Pill>
            <Pill tone={tx.status === 'Open' ? 'good' : tx.status === 'Closed' ? 'solid' : 'dim'}>{tx.status}</Pill>
          </View>
          <Text style={st.title}>{tx.name}</Text>
          {c && <Pressable onPress={() => router.push(`/person/${c.id}`)}><Text style={st.link}>{fullName(c)}</Text></Pressable>}
          <Text style={st.sub}>Agent {userName(s, tx.agentId)}{d.price ? ' · ' + moneyFull(d.price) : ''}{d.commissionPct ? ' · ' + d.commissionPct + '%' : ''}{d.financing ? ' · ' + d.financing : ''}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
            <View style={st.bar}><View style={[st.fill, { width: `${p.pct}%`, backgroundColor: p.pct === 100 ? C.good : C.blue }]} /></View>
            <Text style={st.sub}>{p.approved} of {p.required} required approved</Text>
          </View>
        </Card>

        <SectionTitle>Key dates</SectionTitle>
        <Card>
          {(cfg?.dates || []).map((k, i) => {
            const v = tx.dates?.[k]; const n = v ? dayDiff(v + 'T12:00') : null;
            return (
              <Pressable key={k} onPress={() => router.push({ pathname: '/tx-date', params: { id: tx.id, k } })} style={({ pressed }) => [st.row, i > 0 && st.sep, pressed && st.pressed]}>
                <Text style={[st.rowT, { flex: 1 }]}>{DATE_LABELS[k]}</Text>
                {v ? <Text style={[st.date, n != null && n >= 0 && n <= 2 && k !== 'acceptance' && { color: C.bad }]}>{shortDate(v + 'T12:00')} <Text style={st.dim}>{relDays(v)}</Text></Text> : <Text style={[st.dim, { color: C.blue }]}>Set date</Text>}
              </Pressable>
            );
          })}
        </Card>

        <SectionTitle right={<Text style={st.dim}>{p.waiting ? p.waiting + ' waiting' : ''}</Text>}>Documents</SectionTitle>
        <Card>
          {(cfg?.items || []).map((it, i) => {
            const doc = docs.find((x: any) => x.item === it.key);
            const has = !!doc?.versions?.length;
            const na = !has && !it.required && (tx.na || []).includes(it.key);
            const status = na ? 'na' : has ? doc.status : 'missing';
            const label = na ? 'Not needed' : DOC_STATUS[status]?.label || status;
            const tone = na ? 'dim' : status === 'approved' ? 'good' : status === 'submitted' ? 'warn' : status === 'rejected' ? 'warn' : '';
            return (
              <Pressable key={it.key} onPress={() => router.push({ pathname: '/doc', params: { txId: tx.id, item: it.key, docId: doc?.id || '' } })} style={({ pressed }) => [st.doc, i > 0 && st.sep, pressed && st.pressed]}>
                <View style={[st.dot, { backgroundColor: status === 'approved' ? C.good : status === 'submitted' ? C.warn : status === 'rejected' ? C.bad : na ? C.line2 : 'transparent', borderColor: status === 'missing' ? C.line2 : 'transparent' }]}>
                  {status === 'approved' && <Icon name="check" size={11} color="#fff" />}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[st.rowT, na && { color: C.dim }]} numberOfLines={2}>{it.name}{!it.required ? <Text style={st.dim}>  if applicable</Text> : null}</Text>
                  {status === 'rejected' && doc?.review?.note ? <Text style={[st.dim, { color: C.bad }]} numberOfLines={2}>{doc.review.note}</Text> : null}
                </View>
                <Pill tone={tone}>{label}</Pill>
              </Pressable>
            );
          })}
          {others.map((doc: any) => (
            <Pressable key={doc.id} onPress={() => router.push({ pathname: '/doc', params: { txId: tx.id, docId: doc.id } })} style={({ pressed }) => [st.doc, st.sep, pressed && st.pressed]}>
              <View style={[st.dot, { backgroundColor: doc.status === 'approved' ? C.good : C.warn }]} />
              <Text style={[st.rowT, { flex: 1 }]} numberOfLines={2}>{doc.name}</Text>
              <Pill tone={doc.status === 'approved' ? 'good' : 'warn'}>{DOC_STATUS[doc.status]?.label || doc.status}</Pill>
            </Pressable>
          ))}
          <Pressable onPress={() => router.push({ pathname: '/doc', params: { txId: tx.id, item: 'other' } })} style={({ pressed }) => [st.row, st.sep, pressed && st.pressed]}>
            <Icon name="plus" size={16} color={C.blue} /><Text style={[st.rowT, { color: C.blue }]}>Add another document</Text>
          </Pressable>
        </Card>

        {(tx.parties || []).length > 0 && <>
          <SectionTitle>Parties</SectionTitle>
          <Card>
            {tx.parties.map((pt: any, i: number) => (
              <View key={i} style={[st.row, i > 0 && st.sep]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={st.rowT} numberOfLines={1}>{pt.name || pt.company}</Text>
                  <Text style={st.dim} numberOfLines={1}>{[pt.role, pt.name ? pt.company : ''].filter(Boolean).join(' · ')}</Text>
                </View>
                {!!pt.phone && <Pressable onPress={() => Linking.openURL('tel:' + pt.phone.replace(/[^\d+]/g, ''))} hitSlop={8} style={st.ic} accessibilityLabel={'Call ' + pt.name + ' ' + phoneFmt(pt.phone)}><Icon name="phone" size={15} color={C.good} /></Pressable>}
                {!!pt.email && <Pressable onPress={() => Linking.openURL('mailto:' + pt.email)} hitSlop={8} style={[st.ic, { backgroundColor: C.blueWash }]} accessibilityLabel={'Email ' + pt.name}><Icon name="mail" size={15} color={C.blue} /></Pressable>}
              </View>
            ))}
          </Card>
        </>}

        <Pressable onPress={() => Linking.openURL(webTx(tx.id))} style={{ alignSelf: 'center', padding: 14 }}><Text style={st.dim}>Open escrow, edit details and history on groundhq.app</Text></Pressable>
      </ScrollView>
    </>
  );
}

const st = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '700', color: C.text },
  link: { fontSize: 15.5, color: C.blueDark, fontWeight: '500' },
  sub: { fontSize: 13.5, color: C.muted },
  dim: { fontSize: 13, color: C.dim },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#e8eaee', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, paddingVertical: 10 },
  doc: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  pressed: { backgroundColor: '#f4f5f7' },
  rowT: { fontSize: 15, color: C.text },
  date: { fontSize: 15, color: C.text, fontWeight: '500' },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  ic: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.goodWash, alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
});
