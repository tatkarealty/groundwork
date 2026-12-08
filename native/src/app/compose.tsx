// Note, text or email to one person. Texts and email go out through Groundwork when your
// number or mailbox is connected; otherwise they open Messages or Mail and get logged here.
import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '@/lib/data';
import { act } from '@shared/store.js';
import { phoneFmt, fill } from '@shared/lib.js';
import { optedOut } from '@shared/comm.js';
import { sendComm } from '@/lib/api';
import { smsUrl, mailUrl } from '@/lib/actions';
import { C, Chip } from '@/components/ui';

export default function Compose() {
  const { id, mode = 'note' } = useLocalSearchParams<{ id: string; mode: 'note' | 'text' | 'email' }>();
  const { s, dispatch, comm, toast, mode: dataMode } = useData();
  const c = s.contacts.find((x: any) => x.id === id);
  const addrs: string[] = !c ? [] : mode === 'text' ? (c.phones || []).map((p: any) => p.v) : mode === 'email' ? (c.emails || []).map((e: any) => e.v) : [];
  const [to, setTo] = useState(addrs[0] || '');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  if (!c) return null;
  const live = dataMode === 'ready' && !!to && (mode === 'text' ? !!comm?.text : mode === 'email' ? !!comm?.email : false);
  const blocked = mode === 'text' && optedOut(s, to);
  const ok = !!body.trim() && (mode !== 'email' || !!subject.trim()) && !blocked;
  const agent = s.users.find((u: any) => u.id === c.agentId);
  const templates = s.templates.filter((t: any) => t.kind.toLowerCase() === mode);
  const done = (m: string) => { toast(m); router.back(); };
  const save = async () => {
    if (!ok || busy) return;
    if (mode === 'note') { dispatch({ type: 'activity/add', activity: act(c.id, 'note', body.trim(), { by: s.me }) }); done('Note saved'); return; }
    if (live) {
      setBusy(true);
      try { const r = await sendComm(mode, { contactId: c.id, to, body: body.trim(), subject: subject.trim() }); if (r?.outbox) dispatch({ type: 'rec/merge', kind: 'outbox', rec: r.outbox }); else if (r) dispatch({ type: 'activity/add', activity: r }); done(mode === 'text' ? 'Text sent' : 'Email sent'); }
      catch (e: any) { toast(e.message); setBusy(false); }
      return;
    }
    dispatch({ type: 'activity/add', activity: act(c.id, mode, body.trim(), { dir: 'out', by: s.me, subject: mode === 'email' ? subject.trim() : undefined }) });
    router.back();
    Linking.openURL(mode === 'text' ? smsUrl(to, body.trim()) : mailUrl(to, subject.trim(), body.trim())).catch(() => toast('Couldn’t open ' + (mode === 'text' ? 'Messages' : 'Mail')));
  };
  const title = { note: 'Note', text: 'Text ' + (c.first || ''), email: 'Email ' + (c.first || '') }[mode];
  const action = mode === 'note' ? 'Save' : live ? (busy ? 'Sending…' : 'Send') : 'Next';
  return (
    <>
      <Stack.Screen options={{ title, headerLeft: () => <Pressable onPress={() => router.back()} hitSlop={10}><Text style={x.link}>Cancel</Text></Pressable>, headerRight: () => <Pressable onPress={save} disabled={!ok || busy} hitSlop={10}><Text style={[x.link, { fontWeight: '700' }, (!ok || busy) && { color: C.dim }]}>{action}</Text></Pressable> }} />
      <ScrollView style={{ flex: 1, backgroundColor: C.card }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }}>
        {mode !== 'note' && (
          <View style={x.row}>
            <Text style={x.lab}>To</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 }}>
              {addrs.length > 1 ? addrs.map((a) => <Chip key={a} label={mode === 'text' ? phoneFmt(a) : a} on={to === a} onPress={() => setTo(a)} />) : <Text style={x.val}>{mode === 'text' ? phoneFmt(to) : to}</Text>}
            </View>
          </View>
        )}
        {mode === 'email' && <View style={x.row}><Text style={x.lab}>Subject</Text><TextInput style={[x.val, { flex: 1 }]} value={subject} onChangeText={setSubject} placeholder="What’s it about?" placeholderTextColor={C.dim} /></View>}
        {blocked && <Text style={x.warn}>{c.first || 'This person'} replied STOP, so texts are blocked until they text START.</Text>}
        <TextInput style={x.body} multiline autoFocus value={body} onChangeText={setBody} placeholder={mode === 'note' ? `Anything to remember about ${c.first || 'them'}…` : mode === 'text' ? `Text ${c.first || 'them'}…` : `Write to ${c.first || 'them'}…`} placeholderTextColor={C.dim} textAlignVertical="top" />
        {templates.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{templates.map((t: any) => <Chip key={t.id} label={t.name} onPress={() => { setBody(fill(t.body, c, agent)); if (t.subject) setSubject(fill(t.subject, c, agent)); }} />)}</View>}
        {mode !== 'note' && !live && <Text style={x.hint}>{mode === 'text' ? 'Opens Messages with this text ready to send, and logs it in Groundwork.' : 'Opens Mail with this email ready to send, and logs it in Groundwork.'}{dataMode === 'ready' && comm && !comm[mode] ? (mode === 'email' ? ' Connect your email on groundhq.app to send from Groundwork.' : ' Texting from Groundwork isn’t set up yet.') : ''}</Text>}
      </ScrollView>
    </>
  );
}

const x = StyleSheet.create({
  link: { color: C.blue, fontSize: 17 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  lab: { width: 62, color: C.dim, fontSize: 15 },
  val: { fontSize: 16, color: C.text },
  body: { minHeight: 200, fontSize: 17, color: C.text, lineHeight: 23 },
  warn: { backgroundColor: C.warnWash, color: C.warn, padding: 10, borderRadius: 10, overflow: 'hidden' },
  hint: { fontSize: 13.5, color: C.dim, lineHeight: 19 },
});
