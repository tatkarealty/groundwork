// Add or edit a deal (params: id, or pipeline/contactId for a new one).
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '@/lib/data';
import { allDeals } from '@shared/ctx.js';
import { PIPELINES, fullName, uid, iso, num, dateInput, fromInputs, moneyFull } from '@shared/lib.js';
import { Button, C, Chip } from '@/components/ui';
import { DateField, Field, Group } from '@/components/form';
import { Row } from '@/components/list';

export default function Deal() {
  const p = useLocalSearchParams<{ id?: string; pipeline?: string; contactId?: string }>();
  const { s, dispatch, toast } = useData();
  const deal = p.id ? s.deals.find((d: any) => d.id === p.id) : null;
  const tx = deal ? (s.transactions || []).find((x: any) => x.dealId === deal.id && x.status !== 'Cancelled') : null;
  const live = tx ? allDeals(s).find((x: any) => x.id === deal.id) : null;
  const pipe0 = deal?.pipeline || p.pipeline || 'buyers';
  const [f, setF] = useState<any>(() => deal
    ? { ...deal, price: deal.price != null ? String(deal.price) : '', commissionPct: deal.commissionPct != null ? String(deal.commissionPct) : '', closeDate: deal.closeDate ? dateInput(deal.closeDate) : '' }
    : { pipeline: pipe0, stage: PIPELINES[pipe0].stages[0], contactId: p.contactId || '', name: '', price: '', commissionPct: '2.5', closeDate: '', agentId: (p.contactId && s.contacts.find((c: any) => c.id === p.contactId)?.agentId) || s.me });
  const [q, setQ] = useState('');
  const set = (k: string, v: any) => setF((o: any) => (k === 'pipeline' ? { ...o, pipeline: v, stage: PIPELINES[v].stages[0] } : { ...o, [k]: v }));
  const c = s.contacts.find((x: any) => x.id === f.contactId);
  const ok = !!f.contactId && (!!f.name.trim() || !!c);
  const fromTx = !!(tx && live?.fromTx);
  const save = () => {
    if (!ok) return;
    const data: any = { pipeline: f.pipeline, stage: f.stage, contactId: f.contactId, name: f.name.trim() || `${c.last || c.first} — ${f.pipeline === 'buyers' ? 'purchase' : 'listing'}`, price: num(f.price), commissionPct: Number(f.commissionPct) || 0, closeDate: /^\d{4}-\d{2}-\d{2}$/.test(f.closeDate) ? fromInputs(f.closeDate, '12:00') : null, agentId: f.agentId };
    if (tx) { delete data.price; delete data.commissionPct; delete data.closeDate; if (fromTx) delete data.stage; }
    if (deal) dispatch({ type: 'deal/update', id: deal.id, patch: data });
    else dispatch({ type: 'deal/add', deal: { id: uid('d'), ...data, stageSince: iso(Date.now()), created: iso(Date.now()) } });
    toast(deal ? 'Deal saved' : 'Deal added'); router.back();
  };
  const del = () => Alert.alert('Delete this deal?', deal.name, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deal/delete', id: deal.id }); toast('Deal deleted'); router.back(); } }]);
  const matches = q.trim() ? s.contacts.filter((x: any) => x.stage !== 'Trash' && fullName(x).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8) : [];
  const stages = PIPELINES[f.pipeline].stages.filter((x) => !tx || (x !== 'Pending' && x !== 'Closed'));

  return (
    <>
      <Stack.Screen options={{ title: deal ? 'Deal' : 'New deal', headerLeft: () => <Pressable onPress={() => router.back()} hitSlop={10}><Text style={{ color: C.blue, fontSize: 17 }}>Cancel</Text></Pressable>, headerRight: () => <Pressable onPress={save} disabled={!ok} hitSlop={10}><Text style={{ color: ok ? C.blue : C.dim, fontSize: 17, fontWeight: '700' }}>Save</Text></Pressable> }} />
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Group title="Person">
          {c ? <Row first title={fullName(c)} right={<Text style={{ color: C.blue }}>Change</Text>} onPress={() => { set('contactId', ''); setQ(''); }} />
            : <>
              <Field label="Search people" value={q} onChangeText={setQ} placeholder="Type a name" autoFocus={!deal} />
              {matches.map((x: any) => <Row key={x.id} title={fullName(x)} sub={x.stage} onPress={() => setF((o: any) => ({ ...o, contactId: x.id, agentId: x.agentId || o.agentId }))} />)}
            </>}
        </Group>
        <Group><Field label="Name" value={f.name} onChangeText={(v) => set('name', v)} placeholder="1234 E Main St" /></Group>
        <Group title="Pipeline"><View style={{ flexDirection: 'row', gap: 8, padding: 12 }}>{Object.entries(PIPELINES).map(([k, pp]) => <Chip key={k} label={pp.name} on={f.pipeline === k} onPress={() => set('pipeline', k)} />)}</View></Group>
        <Group title={fromTx ? 'Stage · set by the transaction file' : 'Stage'}>
          {fromTx ? <Text style={{ padding: 14, fontSize: 15.5, color: C.text }}>{live.stage}</Text>
            : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12 }}>{stages.map((x) => <Chip key={x} label={x} on={f.stage === x} onPress={() => set('stage', x)} />)}</View>}
        </Group>
        {tx ? (
          <Group title="From the transaction file">
            <Row first title="Price" right={moneyFull(live?.price)} />
            <Row title="Commission" right={live?.commissionPct != null ? live.commissionPct + '%' : '—'} />
            <Row title="Open transaction file" tone="blue" chevron onPress={() => router.push(`/tx/${tx.id}`)} />
          </Group>
        ) : (
          <Group>
            <Field label="Price" value={f.price} onChangeText={(v) => set('price', v)} keyboardType="number-pad" placeholder="$" />
            <Field label="Commission" value={f.commissionPct} onChangeText={(v) => set('commissionPct', v)} keyboardType="decimal-pad" />
            <DateField label="Close date" value={f.closeDate} onChange={(v) => set('closeDate', v)} />
          </Group>
        )}
        {num(f.price) && Number(f.commissionPct) ? <Text style={{ color: C.muted, marginBottom: 12, marginLeft: 4 }}>Estimated commission {moneyFull((num(f.price) || 0) * Number(f.commissionPct) / 100)}</Text> : null}
        <Group title="Agent"><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12 }}>{s.users.map((u: any) => <Chip key={u.id} label={u.name} on={f.agentId === u.id} onPress={() => set('agentId', u.id)} />)}</View></Group>
        {deal && c && <Button title="Open person" kind="secondary" onPress={() => router.push(`/person/${c.id}`)} style={{ marginBottom: 12 }} />}
        {deal && <Button title="Delete deal" kind="danger" onPress={del} />}
      </ScrollView>
    </>
  );
}
