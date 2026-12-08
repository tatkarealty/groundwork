// One checklist document: see it, upload (scan, photo or file), review, mark not needed.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '@/lib/data';
import { canReview } from '@shared/ctx.js';
import { TX_TYPES, DOC_STATUS, reviewDaysLeft } from '@shared/txdata.js';
import { shortDate, ago } from '@shared/lib.js';
import { Button, C, Card, Icon, Pill, SectionTitle } from '@/components/ui';
import { Field, Group } from '@/components/form';
import { PickedFile, openDoc, pickFile, pickPhoto, removeVersion, reviewDoc, scanPages, setAskMore, uploadDoc } from '@/lib/tx';

const askMorePages = (n: number) => new Promise<boolean>((res) => Alert.alert(`${n} page${n === 1 ? '' : 's'} scanned`, 'Add another page?', [{ text: 'Done', style: 'cancel', onPress: () => res(false) }, { text: 'Add page', onPress: () => res(true) }]));

export default function DocScreen() {
  const { txId, item: itemKey, docId } = useLocalSearchParams<{ txId: string; item?: string; docId?: string }>();
  const { s, dispatch, toast, account, mode } = useData();
  const tx = (s.transactions || []).find((t: any) => t.id === txId);
  const doc = docId ? (s.docs || []).find((d: any) => d.id === docId) : (s.docs || []).find((d: any) => d.txId === txId && d.item === itemKey && itemKey !== 'other');
  const key = doc?.item || itemKey || 'other';
  const item = TX_TYPES[tx?.type]?.items.find((i) => i.key === key) || { key: 'other', name: doc?.name || 'Other document', required: false };
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [sendBack, setSendBack] = useState(false);
  useEffect(() => { setAskMore(askMorePages); }, []);
  if (!tx) return <Text style={{ padding: 20, color: C.muted }}>This transaction isn’t available.</Text>;

  const demo = mode === 'demo';
  const hasFile = !!doc?.versions?.length;
  const na = !hasFile && !item.required && item.key !== 'other' && (tx.na || []).includes(item.key);
  const status = na ? 'na' : hasFile ? doc.status : 'missing';
  const label = na ? 'Not needed' : DOC_STATUS[status]?.label || status;
  const lastV = hasFile ? doc.versions[doc.versions.length - 1] : null;
  const outFor = doc && (s.envelopes || []).some((e: any) => e.docId === doc.id && ['sent', 'finalizing'].includes(e.status));
  const isOwner = !!account && canReview(account);
  const canDelete = !!account && hasFile && doc.status === 'submitted' && !lastV.signed && !outFor && (account.role === 'owner' || account.role === 'lead' || lastV.by?.email === account.email);
  const save = (patch: any, log: string) => dispatch({ type: 'tx/save', tx: { ...tx, ...patch }, log, by: account?.name || null });

  const run = async (what: string, f: () => Promise<void>) => {
    if (demo) { toast('Sample data: sign in to upload and review files.'); return; }
    setBusy(what);
    try { await f(); } catch (e: any) { Alert.alert('Something went wrong', e?.message || 'Try again.'); }
    setBusy(null);
  };
  const upload = (get: () => Promise<PickedFile | null>) => run('Uploading…', async () => {
    const f = await get();
    if (!f) return;
    const d = await uploadDoc(f, { txId: tx.id, item: item.key, docId: item.key === 'other' ? doc?.id : doc?.id, name: item.key === 'other' && !doc ? name.trim() || f.name.replace(/\.[^.]+$/, '') : undefined });
    dispatch({ type: 'doc/merge', doc: d });
    toast('Uploaded. Waiting on broker review.');
    if (item.key === 'other' && !doc) router.setParams({ docId: d.id, item: 'other' });
  });
  const review = (decision: 'approved' | 'rejected') => run('Saving…', async () => {
    const d = await reviewDoc(doc.id, decision, note.trim());
    dispatch({ type: 'doc/merge', doc: d }); setNote(''); setSendBack(false);
    toast(decision === 'approved' ? 'Approved' : 'Sent back to the agent');
  });
  const del = () => Alert.alert('Delete this file?', lastV.fileName, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run('Deleting…', async () => { const d = await removeVersion(doc); dispatch({ type: 'doc/merge', doc: d }); toast('File deleted'); }) }]);
  const view = (v: number, cert = false) => run('Opening…', () => openDoc(doc, v, cert));
  const left = status === 'submitted' ? reviewDaysLeft(doc.submittedAt) : null;

  return (
    <>
      <Stack.Screen options={{ title: hasFile && item.key === 'other' ? doc.name : item.name, headerRight: () => <Pressable onPress={() => router.back()} hitSlop={10}><Text style={{ color: C.blue, fontSize: 17, fontWeight: '600' }}>Done</Text></Pressable> }} />
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Card style={{ padding: 14, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Pill tone={status === 'approved' ? 'good' : status === 'submitted' || status === 'rejected' ? 'warn' : status === 'na' ? 'dim' : ''}>{label}</Pill>
            {!item.required && item.key !== 'other' && <Text style={st.dim}>If applicable</Text>}
            {left != null && <Text style={[st.dim, left <= 1 && { color: C.bad }]}>{left > 0 ? `${left} business day${left === 1 ? '' : 's'} left to review` : 'Review is overdue'}</Text>}
          </View>
          <Text style={st.title}>{hasFile && item.key === 'other' ? doc.name : item.name}</Text>
          <Text style={st.sub}>{tx.name}</Text>
          {status === 'rejected' && doc.review?.note ? <View style={st.note}><Text style={{ color: C.bad, fontWeight: '600' }}>Sent back{doc.review.by?.name ? ' by ' + doc.review.by.name : ''}</Text><Text style={{ color: C.text, marginTop: 2 }}>{doc.review.note}</Text></View> : null}
          {status === 'approved' && doc.review ? <Text style={st.dim}>Approved{doc.review.by?.name ? ' by ' + doc.review.by.name : ''}{doc.review.at ? ' · ' + shortDate(doc.review.at) : ''}{doc.review.note ? ' · ' + doc.review.note : ''}</Text> : null}
          {outFor && <Text style={[st.dim, { color: C.warn }]}>Out for signature right now.</Text>}
        </Card>

        {busy && <View style={st.busy}><ActivityIndicator color={C.blue} /><Text style={st.sub}>{busy}</Text></View>}

        {hasFile && <>
          <SectionTitle>Files</SectionTitle>
          <Card>
            {doc.versions.map((v: any, i: number) => ({ v, i })).reverse().map(({ v, i }: any, n: number) => (
              <Pressable key={i} onPress={() => view(i)} disabled={!!busy} style={({ pressed }) => [st.row, n > 0 && st.sep, pressed && st.pressed]}>
                <Icon name={v.signed ? 'sign' : 'doc'} size={18} color={C.blue} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={st.rowT} numberOfLines={1}>{v.fileName}</Text>
                  <Text style={st.dim} numberOfLines={1}>{i === doc.versions.length - 1 ? 'Newest · ' : `Version ${i + 1} · `}{v.by?.name || ''}{v.at ? ' · ' + ago(v.at) : ''}{v.signed ? ' · e-signed' : ''}</Text>
                </View>
                <Text style={{ color: C.blue, fontSize: 15 }}>View</Text>
              </Pressable>
            ))}
            {lastV?.signed && lastV?.cert && <Pressable onPress={() => view(doc.versions.length - 1, true)} style={({ pressed }) => [st.row, st.sep, pressed && st.pressed]}><Icon name="check" size={16} color={C.good} /><Text style={[st.rowT, { flex: 1 }]}>Signing certificate</Text><Text style={{ color: C.blue }}>View</Text></Pressable>}
          </Card>
        </>}

        {isOwner && status === 'submitted' && <>
          <SectionTitle>Broker review</SectionTitle>
          {sendBack ? (
            <Group>
              <Field label="What needs fixing?" value={note} onChangeText={setNote} placeholder="e.g. Missing seller initials on page 3" multiline autoFocus />
            </Group>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {sendBack
              ? <><Button title="Cancel" kind="secondary" onPress={() => { setSendBack(false); setNote(''); }} style={{ flex: 1 }} /><Button title="Send back" kind="danger" disabled={!note.trim() || !!busy} onPress={() => review('rejected')} style={{ flex: 1 }} /></>
              : <><Button title="Send back" kind="secondary" onPress={() => setSendBack(true)} style={{ flex: 1 }} /><Button title="Approve" kind="good" icon="check" disabled={!!busy} onPress={() => review('approved')} style={{ flex: 1 }} /></>}
          </View>
        </>}

        {!na && !outFor && <>
          <SectionTitle>{hasFile ? 'Upload a new version' : 'Add the document'}</SectionTitle>
          {item.key === 'other' && !doc && <Group><Field label="Document name" value={name} onChangeText={setName} placeholder="e.g. Termite report" /></Group>}
          <Card>
            <UpRow icon="camera" label="Scan with camera" hint="Take a photo of each page. They become one PDF." onPress={() => upload(scanPages)} disabled={!!busy} />
            <UpRow icon="photo" label="Choose a photo" onPress={() => upload(pickPhoto)} disabled={!!busy} sep />
            <UpRow icon="folder" label="Choose a file" hint="PDF, Word, Excel or image, from Files" onPress={() => upload(pickFile)} disabled={!!busy} sep />
          </Card>
        </>}

        {!hasFile && !item.required && item.key !== 'other' && (
          <Button title={na ? 'Put back on the checklist' : 'Mark not needed'} kind="secondary" style={{ marginTop: 16 }}
            onPress={() => { save({ na: na ? (tx.na || []).filter((k: string) => k !== item.key) : [...new Set([...(tx.na || []), item.key])] }, `${item.name} ${na ? 'marked needed again' : 'marked not needed'}`); toast(na ? 'Back on the checklist' : 'Marked not needed'); }} />
        )}
        {canDelete && <Button title="Delete newest file" kind="danger" style={{ marginTop: 16 }} disabled={!!busy} onPress={del} />}
        {hasFile && doc.status !== 'submitted' && <Text style={[st.dim, { marginTop: 14, textAlign: 'center' }]}>Reviewed files stay with the transaction. Upload a new version to replace it.</Text>}
      </ScrollView>
    </>
  );
}

function UpRow({ icon, label, hint, onPress, disabled, sep }: { icon: string; label: string; hint?: string; onPress: () => void; disabled?: boolean; sep?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [st.row, sep && st.sep, pressed && st.pressed, disabled && { opacity: 0.5 }]}>
      <View style={st.upIc}><Icon name={icon} size={17} color={C.blue} /></View>
      <View style={{ flex: 1 }}><Text style={st.rowT}>{label}</Text>{hint ? <Text style={st.dim}>{hint}</Text> : null}</View>
      <Icon name="chevron" size={14} color={C.dim} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  title: { fontSize: 19, fontWeight: '700', color: C.text },
  sub: { fontSize: 14, color: C.muted },
  dim: { fontSize: 13, color: C.dim },
  note: { backgroundColor: '#fdecec', borderRadius: 10, padding: 10 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center', padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, paddingVertical: 10 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  pressed: { backgroundColor: '#f4f5f7' },
  rowT: { fontSize: 15.5, color: C.text },
  upIc: { width: 34, height: 34, borderRadius: 9, backgroundColor: C.blueWash, alignItems: 'center', justifyContent: 'center' },
});
