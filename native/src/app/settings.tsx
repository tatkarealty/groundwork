// Email & phone settings: mailbox, business number, the cell Groundwork rings, signature.
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useData } from '@/lib/data';
import { api, BASE } from '@/lib/api';
import { phoneFmt, stamp } from '@shared/lib.js';
import { Button, C, Card, Icon, Pill, SectionTitle } from '@/components/ui';
import { Row } from '@/components/list';

const PROV: Record<string, { label: string; color: string }> = { microsoft: { label: 'Outlook / Microsoft 365', color: '#0a64d0' }, google: { label: 'Gmail / Google Workspace', color: '#d93025' } };

export default function Settings() {
  const { s, dispatch, toast, account, comm, refreshComm, mode } = useData();
  const me = s.users.find((u: any) => (u.email || '').toLowerCase() === (account?.email || '').toLowerCase());
  const [sig, setSig] = useState(me?.signature || '');
  const ph = comm?.phone || {};
  const [cell, setCell] = useState(ph.cell ? phoneFmt(ph.cell) : '');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setSig(me?.signature || ''); }, [me?.id]);
  useEffect(() => { setCell(ph.cell ? phoneFmt(ph.cell) : ''); }, [ph.cell]);
  const demo = mode === 'demo';
  const mb = comm?.mailbox;
  const run = async (f: () => Promise<void>) => {
    if (demo) { toast('Sample data: sign in to change settings.'); return; }
    setBusy(true); try { await f(); } catch (e: any) { Alert.alert('Something went wrong', e?.message || 'Try again.'); } setBusy(false);
  };
  const web = async (hash: string) => { await WebBrowser.openBrowserAsync(BASE + '/#' + hash); await refreshComm(); };
  const cellDigits = cell.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  const cellChanged = cellDigits !== String(ph.cell || '').replace(/\D/g, '').replace(/^1/, '');

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <SectionTitle>Your mailbox</SectionTitle>
      <Card>
        {mb ? <>
          <Row first left={<View style={[st.logo, { backgroundColor: PROV[mb.provider]?.color || C.blue }]}><Icon name="mail" size={16} color="#fff" /></View>}
            title={mb.address} sub={`${PROV[mb.provider]?.label || ''}${mb.lastSyncAt ? ' · checked ' + stamp(mb.lastSyncAt) : ''}`} right={<Pill tone={mb.error ? 'warn' : 'good'}>{mb.error ? 'Needs attention' : 'Connected'}</Pill>} />
          {mb.error ? <Text style={st.warn}>{mb.error}</Text> : null}
          {mb.error ? <Row title="Reconnect on groundhq.app" tone="blue" chevron onPress={() => web('email')} /> : null}
          <Row title="Disconnect" tone="bad" onPress={() => Alert.alert('Disconnect your mailbox?', 'Groundwork stops sending from it and stops checking it for replies.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Disconnect', style: 'destructive', onPress: () => run(async () => { await api('/api/comm/disconnect', {}); await refreshComm(); toast('Mailbox disconnected'); }) }])} />
        </> : <>
          <Text style={st.p}>Connect the inbox you already use. Emails you send from Groundwork go out from it, and replies from your leads land on their timeline.</Text>
          <Row title="Connect Gmail or Outlook" sub="Opens groundhq.app to sign in with Google or Microsoft" tone="blue" chevron onPress={() => web('email')} />
        </>}
      </Card>
      {!mb && <Text style={st.note}>{comm?.email ? `Until you connect, email goes out as ${comm.emailFrom}.` : 'Until you connect a mailbox, Groundwork can’t send email for you.'}</Text>}

      <SectionTitle>Business number</SectionTitle>
      <Card>
        {!comm?.voice ? <Text style={st.p}>Phone numbers aren’t set up yet. Your broker needs to connect Twilio.</Text>
          : ph.number ? <Row first left={<View style={[st.logo, { backgroundColor: C.blue }]}><Icon name="phone" size={16} color="#fff" /></View>} title={phoneFmt(ph.number)} sub="Texts and calls from Groundwork use this number" right={<Pill tone="good">Active</Pill>} />
          : <Row first title="Get a business number" sub="Pick one by area code on groundhq.app" tone="blue" chevron onPress={() => web('email')} />}
      </Card>

      {comm?.voice && <>
        <SectionTitle>Your cell</SectionTitle>
        <Card style={{ padding: 14, gap: 10 }}>
          <Text style={st.dim}>When you call a lead from Groundwork, we ring this phone first, then connect them. They see your business number.</Text>
          <TextInput value={cell} onChangeText={setCell} placeholder="(602) 555-0100" placeholderTextColor={C.dim} keyboardType="phone-pad" style={st.input} />
          <Button title={busy ? 'Saving…' : 'Save cell'} disabled={busy || !cellChanged || (!!cellDigits && cellDigits.length !== 10)} onPress={() => run(async () => { await api('/api/comm/phone/cell', { cell }); await refreshComm(); toast(cell ? 'Cell saved' : 'Cell removed'); })} />
        </Card>
      </>}

      <SectionTitle>Email signature</SectionTitle>
      <Card style={{ padding: 14, gap: 10 }}>
        <TextInput value={sig} onChangeText={setSig} multiline maxLength={1500} placeholder={`${account?.name || 'Your name'}\nTatka Realty\n(602) 555-0100`} placeholderTextColor={C.dim} style={[st.input, { minHeight: 110, textAlignVertical: 'top' }]} />
        <Button title="Save signature" disabled={!me || sig === (me?.signature || '')} onPress={() => { dispatch({ type: 'user/update', id: me.id, patch: { signature: sig.trim() } }); toast('Signature saved'); }} />
      </Card>
      {me && <Card>
        <View style={st.sw}>
          <Text style={{ flex: 1, fontSize: 15.5, color: C.text }}>Track email opens and link clicks</Text>
          <Switch value={me.trackEmail !== false} onValueChange={(v) => dispatch({ type: 'user/update', id: me.id, patch: { trackEmail: v } })} trackColor={{ true: C.blue }} />
        </View>
      </Card>}
      <Pressable onPress={() => web('email')} style={{ alignSelf: 'center', padding: 12 }}><Text style={st.dim}>Email blasts and team settings are on groundhq.app</Text></Pressable>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  logo: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  p: { fontSize: 14.5, color: C.muted, padding: 14, paddingBottom: 6, lineHeight: 20 },
  warn: { color: C.warn, paddingHorizontal: 14, paddingBottom: 10, fontSize: 13.5 },
  note: { color: C.dim, fontSize: 12.5, marginTop: -4, marginBottom: 4, paddingHorizontal: 4 },
  dim: { fontSize: 13.5, color: C.dim, lineHeight: 19 },
  input: { borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, borderRadius: 10, padding: 10, fontSize: 16, color: C.text, backgroundColor: '#fff' },
  sw: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
});
