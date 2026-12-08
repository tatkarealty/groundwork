// One signing request: who has signed, sign it yourself, remind, finish, void, file it.
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as Clipboard from 'expo-clipboard';
import { useData } from '@/lib/data';
import { TX_TYPES } from '@shared/txdata.js';
import { SIGNER_STATUS } from '@shared/esigndata.js';
import { fullName, stamp } from '@shared/lib.js';
import { Button, C, Card, Chip, Empty, Icon, SectionTitle } from '@/components/ui';
import { Row } from '@/components/list';
import { esign, isMine, needsMe, openEnvFile, signLink, statusOf, turnOf } from '@/lib/esign';

const TONE: Record<string, [string, string]> = { warn: [C.warnWash, C.warn], blue: [C.blueWash, C.blueDark], good: [C.goodWash, C.good], bad: [C.badWash, C.bad], '': ['#eef0f2', C.muted] };

export default function Signing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, dispatch, toast, account, mode, refresh } = useData();
  const e = (s.envelopes || []).find((x: any) => x.id === id);
  const [busy, setBusy] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [filing, setFiling] = useState(false);
  const [fileTx, setFileTx] = useState('');
  const [fileItem, setFileItem] = useState('other');
  const [all, setAll] = useState(false);
  if (!e) return <><Stack.Screen options={{ title: 'Signing' }} /><Empty>This signing request isn’t available.</Empty></>;

  const email = account?.email;
  const st = statusOf(e, email); const [bg, fg] = TONE[st.tone];
  const me = e.signers.find((x: any) => isMine(x, email));
  const allSigned = e.signers.every((x: any) => x.status === 'signed');
  const canEdit = account && (account.role === 'owner' || isMine(e.createdBy || {}, email));
  const tx = e.txId ? (s.transactions || []).find((t: any) => t.id === e.txId) : null;
  const c = e.contactId ? s.contacts.find((x: any) => x.id === e.contactId) : null;
  const signers = e.ordered ? e.signers.slice().sort((a: any, b: any) => (a.order || 1) - (b.order || 1)) : e.signers;
  const events = (e.events || []).slice().reverse();

  const run = async (key: string, f: () => Promise<any>, msg?: string) => {
    if (mode === 'demo') { toast('Sample data: sign in to send, sign and remind.'); return null; }
    setBusy(key);
    try {
      const d = await f();
      if (d?.envelope) dispatch({ type: 'env/merge', envelope: d.envelope });
      if (d?.doc) dispatch({ type: 'doc/merge', doc: d.doc });
      if (msg) toast(msg);
      setBusy(null); return d || true;
    } catch (er: any) { setBusy(null); Alert.alert('Something went wrong', er?.message || 'Try again.'); return null; }
  };
  const signNow = () => run('sign', async () => { const url = await signLink(e.id, me.id); await WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET }); await refresh(); });
  const remindAll = async () => {
    const t = turnOf(e);
    const list = e.signers.filter((x: any) => x.status !== 'signed' && x.status !== 'queued' && (x.order || 1) === t && !isMine(x, email));
    if (!list.length) { toast('Nobody else to remind right now'); return; }
    for (const x of list) if (!(await run('remind', () => esign('remind', { envId: e.id, signerId: x.id })))) return;
    toast(list.length === 1 ? `Reminder sent to ${list[0].name}` : `Reminders sent to ${list.length} people`);
  };
  const copyLink = (x: any) => run(x.id, async () => { const url = await signLink(e.id, x.id); await Clipboard.setStringAsync(url); }, 'Signing link copied');
  const view = (q: string) => run('view' + q, () => openEnvFile(e.id, q));
  const openTxs = (s.transactions || []).filter((t: any) => t.status !== 'Cancelled').sort((a: any, b: any) => Number(b.contactId === e.contactId) - Number(a.contactId === e.contactId));
  const pickTx = openTxs.find((t: any) => t.id === fileTx);

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text style={ss.title}>{e.name}</Text>
        <Text style={ss.meta}>From {e.createdBy?.name} · Sent {stamp(e.createdAt)}{e.completedAt ? ' · Completed ' + stamp(e.completedAt) : ''}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4 }}>
          {c && <Pressable onPress={() => router.push(`/person/${c.id}`)}><Text style={ss.link}>{fullName(c)}</Text></Pressable>}
          {tx && <Pressable onPress={() => router.push(`/tx/${tx.id}`)}><Text style={ss.link}>{tx.name}</Text></Pressable>}
        </View>

        <View style={[ss.banner, { backgroundColor: bg }]}>
          <Icon name={st.icon} size={18} color={fg} />
          <Text style={{ flex: 1, color: fg, fontSize: 15 }}><Text style={{ fontWeight: '700' }}>{st.label}</Text> · {st.sub}</Text>
          {busy && <ActivityIndicator color={fg} />}
        </View>
        {e.status === 'declined' && <Text style={ss.warn}>{e.signers.find((x: any) => x.status === 'declined')?.name} declined: {e.signers.find((x: any) => x.status === 'declined')?.declineReason}</Text>}
        {e.status === 'voided' && <Text style={ss.warn}>Voided: {e.voidReason}</Text>}

        <View style={{ gap: 10, marginTop: 14 }}>
          {needsMe(e, email) && me && <Button title="Sign now" icon="sign" onPress={signNow} disabled={!!busy} />}
          {e.status === 'sent' && allSigned && <Button title="Finish signed copy" onPress={() => run('fin', () => esign('finalize', { envId: e.id }), 'Signed copy ready')} disabled={!!busy} />}
          {e.status === 'sent' && e.emailed && !allSigned && <Button title="Remind signers" icon="mail" kind="secondary" onPress={remindAll} disabled={!!busy} />}
          {e.status === 'completed' && <Button title="View signed copy" icon="doc" onPress={() => view('')} disabled={!!busy} />}
          {e.status === 'completed' && e.cert && <Button title="Signing certificate" icon="check" kind="secondary" onPress={() => view('&which=certificate')} disabled={!!busy} />}
        </View>

        <SectionTitle right={e.ordered ? <Text style={ss.dim}>Signing in order</Text> : undefined}>Recipients</SectionTitle>
        <Card>
          {signers.map((x: any, i: number) => (
            <View key={x.id} style={[ss.rc, i > 0 && ss.sep]}>
              <View style={[ss.av, x.status === 'signed' && { backgroundColor: C.good }]}>{x.status === 'signed' ? <Icon name="check" size={14} color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{x.name.split(/\s+/).map((p: string) => p[0]).join('').slice(0, 2).toUpperCase()}</Text>}</View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={ss.name} numberOfLines={1}>{e.ordered ? (x.order || 1) + '. ' : ''}{x.name}</Text>
                <Text style={ss.dim} numberOfLines={1}>{x.role || 'Signer'} · {x.status === 'signed' && x.signedAt ? 'Signed ' + stamp(x.signedAt) : x.viewedAt ? 'Opened ' + stamp(x.viewedAt) : SIGNER_STATUS[x.status]}</Text>
              </View>
              {e.status === 'sent' && x.status !== 'signed' && !isMine(x, email) && (e.emailed
                ? x.status !== 'queued' && <Pressable onPress={() => run(x.id, () => esign('remind', { envId: e.id, signerId: x.id }), 'Reminder sent')} hitSlop={8}><Text style={ss.act}>Remind</Text></Pressable>
                : <Pressable onPress={() => copyLink(x)} hitSlop={8}><Text style={ss.act}>Copy link</Text></Pressable>)}
            </View>
          ))}
          {(e.ccs || []).map((x: any) => <Row key={x.email} title={x.name || x.email} sub="Receives a copy" />)}
        </Card>

        <SectionTitle>Document</SectionTitle>
        <Card>
          <Row first left={<Icon name="doc" size={18} color={C.blue} />} title={e.fileName} sub={`${e.pageCount ? e.pageCount + ' page' + (e.pageCount === 1 ? '' : 's') + ' · ' : ''}${e.fields?.length || 0} fields`} right={<Text style={ss.act}>Original</Text>} onPress={() => view('&which=original')} />
          {e.status === 'completed' && (e.docId && tx
            ? <Row title={'Filed in ' + tx.name} tone="blue" chevron onPress={() => router.push(`/tx/${tx.id}`)} />
            : e.noFile ? <Row title="No transaction file needed" right={<Text style={ss.act}>Undo</Text>} onPress={() => run('nofile', () => esign('no-file', { envId: e.id, value: false }), 'Back in To file')} />
            : !filing ? <>
                <Row title="File in a transaction" tone="blue" chevron onPress={() => { setFiling(true); setFileTx(openTxs.find((t: any) => t.contactId === e.contactId)?.id || ''); }} />
                <Row title="No filing needed" onPress={() => run('nofile', () => esign('no-file', { envId: e.id, value: true }), 'Marked as not needing a transaction file')} />
              </> : null)}
        </Card>
        {filing && <Card style={{ padding: 12, gap: 10 }}>
          <Text style={ss.dim}>Transaction</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{openTxs.map((t: any) => <Chip key={t.id} label={t.name} on={fileTx === t.id} onPress={() => { setFileTx(t.id); setFileItem('other'); }} />)}</View>
          {pickTx && <>
            <Text style={ss.dim}>Checklist item</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[...(TX_TYPES[pickTx.type]?.items || []), { key: 'other', name: 'Other documents' }].map((it: any) => <Chip key={it.key} label={it.name} on={fileItem === it.key} onPress={() => setFileItem(it.key)} />)}</View>
          </>}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Cancel" kind="secondary" onPress={() => setFiling(false)} style={{ flex: 1 }} />
            <Button title="File it" disabled={!fileTx || !!busy} onPress={async () => { if (await run('file', () => esign('file-to', { envId: e.id, txId: fileTx, item: fileItem }), 'Filed. It’s waiting in the review queue.')) setFiling(false); }} style={{ flex: 1 }} />
          </View>
        </Card>}

        {(e.subject || e.message) && <>
          <SectionTitle>Message</SectionTitle>
          <Card style={{ padding: 14 }}><Text style={ss.name}>{e.subject || `Please sign: ${e.name}`}</Text>{e.message ? <Text style={[ss.dim, { marginTop: 4, fontSize: 14 }]}>{e.message}</Text> : null}</Card>
        </>}

        <SectionTitle>History</SectionTitle>
        <Card>
          {(all ? events : events.slice(0, 6)).map((x: any, i: number) => <Row key={i} first={i === 0} title={x.text} sub={stamp(x.at) + (x.ip ? ' · ' + x.ip : '')} />)}
          {events.length > 6 && !all && <Row title={`Show all ${events.length}`} tone="blue" onPress={() => setAll(true)} />}
        </Card>

        {e.status === 'sent' && canEdit && (voiding ? (
          <Card style={{ padding: 12, gap: 10 }}>
            <Text style={ss.name}>Void this request?</Text>
            <Text style={ss.dim}>Signing links stop working and signers see your reason.</Text>
            <TextInput value={reason} onChangeText={setReason} placeholder="Reason" placeholderTextColor={C.dim} style={ss.input} autoFocus />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Keep it" kind="secondary" onPress={() => setVoiding(false)} style={{ flex: 1 }} />
              <Button title="Void request" kind="danger" disabled={!reason.trim() || !!busy} onPress={async () => { if (await run('void', () => esign('void', { envId: e.id, reason: reason.trim() }), 'Voided. The links no longer work.')) setVoiding(false); }} style={{ flex: 1 }} />
            </View>
          </Card>
        ) : <Button title="Void request" kind="danger" onPress={() => { setVoiding(true); setReason(''); }} style={{ marginTop: 4 }} />)}
        <Text style={[ss.dim, { textAlign: 'center', marginTop: 14 }]}>Envelope ID {e.id}</Text>
      </ScrollView>
    </>
  );
}

const ss = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '700', color: C.text },
  meta: { fontSize: 13.5, color: C.muted, marginTop: 4 },
  link: { color: C.blueDark, fontSize: 14.5, fontWeight: '500' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, padding: 12, marginTop: 14 },
  warn: { color: C.bad, marginTop: 8, fontSize: 14 },
  rc: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  av: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15.5, fontWeight: '600', color: C.text },
  dim: { fontSize: 13, color: C.dim },
  act: { color: C.blue, fontSize: 15 },
  input: { borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, borderRadius: 10, padding: 10, fontSize: 16, color: C.text },
});
