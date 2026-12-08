import React, { useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useData } from '@/lib/data';
import { userName, allDeals } from '@shared/ctx.js';
import { STAGES, money, fullName, phoneFmt, primaryPhone, primaryEmail, ago, dayDiff } from '@shared/lib.js';
import { Avatar, C, Card, Empty, Icon, SectionTitle, Segmented, StagePill, stageColors } from '@/components/ui';
import { Timeline } from '@/components/timeline';
import { TaskRow, ApptRow } from '@/components/rows';
import { callPerson } from '@/lib/actions';
import { Row } from '@/components/list';
import { BASE } from '@/lib/api';

export default function Person() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, dispatch, comm, toast } = useData();
  const c = s.contacts.find((x: any) => x.id === id);
  const [tab, setTab] = useState('activity');
  useEffect(() => { if (c?.unread) dispatch({ type: 'contact/read', id: c.id }); }, [c?.id]);
  if (!c) return <><Stack.Screen options={{ title: 'Person' }} /><Empty>This person no longer exists.</Empty></>;
  const phone = primaryPhone(c), email = primaryEmail(c);
  const tasks = s.tasks.filter((t: any) => !t.done && t.contactId === c.id).sort((a: any, b: any) => a.due.localeCompare(b.due));
  const appts = s.appts.filter((a: any) => a.contactId === c.id && dayDiff(a.start) >= 0).sort((a: any, b: any) => a.start.localeCompare(b.start));
  const [stageBg, stageFg] = stageColors(c.stage);
  const pickStage = () => {
    const opts = STAGES.filter((x: string) => x !== 'Trash');
    const set = (v: string) => { dispatch({ type: 'contact/update', id: c.id, patch: { stage: v } }); toast('Stage: ' + v); };
    if (Platform.OS === 'ios') ActionSheetIOS.showActionSheetWithOptions({ title: 'Stage', options: [...opts, 'Cancel'], cancelButtonIndex: opts.length }, (i) => { if (i < opts.length) set(opts[i]); });
    else Alert.alert('Stage', '', [...opts.slice(0, 8).map((o: string) => ({ text: o, onPress: () => set(o) })), { text: 'Cancel', style: 'cancel' as const }]);
  };
  const compose = (mode: string) => router.push({ pathname: '/compose', params: { id: c.id, mode } });
  return (
    <>
      <Stack.Screen options={{ title: fullName(c), headerRight: () => <Pressable onPress={() => router.push({ pathname: '/new-person', params: { id: c.id } })} hitSlop={10}><Text style={{ color: C.blue, fontSize: 17 }}>Edit</Text></Pressable> }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={st.hero}>
          <Avatar c={c} size={72} />
          <Text style={st.name}>{fullName(c)}</Text>
          <Pressable onPress={pickStage} style={[st.stage, { backgroundColor: stageBg }]} accessibilityLabel={'Stage ' + c.stage + ', change'}>
            <Text style={{ color: stageFg, fontWeight: '600', fontSize: 14 }}>{c.stage}</Text><Text style={{ color: stageFg, fontSize: 11 }}>▼</Text>
          </Pressable>
          <Text style={st.meta}>{c.lastComm ? 'Last contacted ' + ago(c.lastComm).toLowerCase() : 'Not contacted yet'}{c.source ? ' · ' + c.source : ''}{c.agentId !== s.me ? ' · ' + userName(s, c.agentId) : ''}</Text>
          <View style={st.actions}>
            <Action icon="phone" label="Call" disabled={!phone} onPress={() => callPerson(c, comm, (a) => dispatch({ type: 'activity/add', activity: a }), toast)} />
            <Action icon="text" label="Text" disabled={!phone} onPress={() => compose('text')} />
            <Action icon="mail" label="Email" disabled={!email} onPress={() => compose('email')} />
            <Action icon="note" label="Note" onPress={() => compose('note')} />
          </View>
        </View>
        <View style={{ paddingHorizontal: 16, paddingTop: 14 }}>
          <Segmented value={tab} onChange={setTab} options={[['activity', 'Activity'], ['next', 'Up next' + (tasks.length + appts.length ? ` (${tasks.length + appts.length})` : '')], ['details', 'Details']]} />
        </View>
        <View style={{ paddingHorizontal: 16 }}>
          {tab === 'activity' && <Timeline c={c} />}
          {tab === 'next' && <>
            <SectionTitle right={<Pressable onPress={() => router.push({ pathname: '/task', params: { contactId: c.id } })} hitSlop={8}><Text style={st.add}>+ Add task</Text></Pressable>}>Tasks</SectionTitle>
            <Card>{tasks.length ? tasks.map((t: any) => <TaskRow key={t.id} t={t} showPerson={false} />) : <Empty small>No open tasks.</Empty>}</Card>
            <SectionTitle>Appointments</SectionTitle>
            <Card>{appts.length ? appts.map((a: any) => <ApptRow key={a.id} a={a} />) : <Empty small>Nothing scheduled.</Empty>}</Card>
          </>}
          {tab === 'details' && <Details c={c} />}
        </View>
      </ScrollView>
    </>
  );
}

function Action({ icon, label, onPress, disabled }: { icon: string; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [st.act, { opacity: disabled ? 0.35 : pressed ? 0.6 : 1 }]} accessibilityRole="button" accessibilityLabel={label}>
      <View style={st.actIc}><Icon name={icon} size={22} color={C.blue} /></View>
      <Text style={st.actT}>{label}</Text>
    </Pressable>
  );
}

function Details({ c }: { c: any }) {
  const { s, toast } = useData();
  const addr = typeof c.address === 'string' ? c.address : [c.address?.street, c.address?.city, c.address?.state, c.address?.zip].filter(Boolean).join(', ');
  const copy = async (v: string) => { await Clipboard.setStringAsync(v); toast('Copied'); };
  const rows = [
    ...(c.phones || []).map((p: any) => ({ icon: 'phone', label: p.label || 'Phone', v: phoneFmt(p.v), url: 'tel:' + p.v.replace(/[^\d+]/g, ''), copy: phoneFmt(p.v) })),
    ...(c.emails || []).map((e: any) => ({ icon: 'mail', label: e.label || 'Email', v: e.v, url: 'mailto:' + e.v, copy: e.v })),
    addr && { icon: 'home', label: 'Address', v: addr, url: 'https://maps.apple.com/?q=' + encodeURIComponent(addr), copy: addr },
    c.source && { icon: 'lead', label: 'Source', v: c.source },
    { icon: 'user', label: 'Agent', v: userName(s, c.agentId) },
    c.timeframe && { icon: 'clock', label: 'Timeframe', v: c.timeframe },
    (c.priceMin || c.priceMax) && { icon: 'money', label: 'Price', v: [c.priceMin, c.priceMax].filter(Boolean).map((n: number) => '$' + Math.round(n).toLocaleString('en-US')).join(' – ') },
    c.lender && { icon: 'deal', label: 'Lender', v: c.lender },
  ].filter(Boolean) as any[];
  const deals = allDeals(s, { commercial: true }).filter((d: any) => d.contactId === c.id);
  const txs = (s.transactions || []).filter((t: any) => t.contactId === c.id && !deals.some((d: any) => d.txId === t.id));
  return (
    <>
      <SectionTitle right={<Pressable onPress={() => router.push({ pathname: '/deal', params: { contactId: c.id } })} hitSlop={8}><Text style={{ color: C.blue, fontSize: 14.5 }}>Add deal</Text></Pressable>}>Deals</SectionTitle>
      <Card>
        {deals.length || txs.length ? <>
          {deals.map((d: any, i: number) => <Row key={d.id} first={i === 0} left={<Icon name={d.txId ? 'folder' : 'deal'} size={17} color={C.blue} />} title={d.name} sub={`${d.stage}${d.price ? ' · ' + money(d.price) : ''}`} chevron onPress={() => (d.virtual ? router.push(`/tx/${d.txId}`) : router.push({ pathname: '/deal', params: { id: d.id } }))} />)}
          {txs.map((t: any, i: number) => <Row key={t.id} first={!deals.length && i === 0} left={<Icon name="folder" size={17} color={C.blue} />} title={t.name} sub={'Transaction · ' + t.status} chevron onPress={() => router.push(`/tx/${t.id}`)} />)}
        </> : <Text style={{ padding: 14, color: C.dim }}>No deals yet.</Text>}
      </Card>
      <Card>
        {rows.map((r, i) => (
          <Pressable key={i} onPress={() => r.url && Linking.openURL(r.url)} onLongPress={() => r.copy && copy(r.copy)} style={({ pressed }) => [st.det, i > 0 && st.detSep, pressed && r.url && { backgroundColor: '#f4f5f7' }]}>
            <Icon name={r.icon} size={17} color={C.dim} />
            <View style={{ flex: 1 }}>
              <Text style={st.detL}>{r.label}</Text>
              <Text style={[st.detV, r.url && { color: C.blueDark }]}>{r.v}</Text>
            </View>
          </Pressable>
        ))}
      </Card>
      {(c.tags || []).length > 0 && <><SectionTitle>Tags</SectionTitle><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{c.tags.map((t: string) => <View key={t} style={st.tag}><Text style={{ fontSize: 13.5, color: C.text }}>{t}</Text></View>)}</View></>}
      {!!c.background && <><SectionTitle>Background</SectionTitle><Card style={{ padding: 14 }}><Text style={{ fontSize: 15, color: C.text, lineHeight: 21 }}>{c.background}</Text></Card></>}
      <Pressable onPress={() => Linking.openURL(BASE + '/#person-' + c.id)} style={{ alignSelf: 'center', padding: 14 }}><Text style={{ color: C.dim, fontSize: 14 }}>Open full profile on groundhq.app</Text></Pressable>
    </>
  );
}

const st = StyleSheet.create({
  hero: { alignItems: 'center', paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18, backgroundColor: C.card },
  name: { fontSize: 24, fontWeight: '700', color: C.text, marginTop: 10, textAlign: 'center' },
  stage: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, marginTop: 8 },
  meta: { marginTop: 8, fontSize: 13.5, color: C.dim, textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch', marginTop: 18, maxWidth: 380, width: '100%' },
  act: { alignItems: 'center', gap: 6, minWidth: 64 },
  actIc: { width: 54, height: 54, borderRadius: 27, backgroundColor: C.blueWash, alignItems: 'center', justifyContent: 'center' },
  actT: { fontSize: 13, fontWeight: '600', color: C.blue },
  add: { color: C.blue, fontSize: 15, fontWeight: '500' },
  det: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11, paddingHorizontal: 14 },
  detSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  detL: { fontSize: 12, color: C.dim, textTransform: 'capitalize' },
  detV: { fontSize: 15.5, color: C.text },
  tag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: C.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
});
