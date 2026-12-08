// One conversation, iMessage style, with a composer at the bottom.
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '@/lib/data';
import { act } from '@shared/store.js';
import { fullName, phoneFmt, primaryPhone, primaryEmail, time } from '@shared/lib.js';
import { isEscrowEmail, optedOut, TEXT_STATUS } from '@shared/comm.js';
import { sendComm } from '@/lib/api';
import { dial, smsUrl, mailUrl } from '@/lib/actions';
import { dayLabel, Body } from '@/components/timeline';
import { C, Icon } from '@/components/ui';

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, dispatch, comm, toast, mode: dataMode } = useData();
  const c = s.contacts.find((x: any) => x.id === id);
  const insets = useSafeAreaInsets();
  const headerH = insets.top + 44; // iOS navigation bar
  const [mode, setMode] = useState<'text' | 'email'>(c && primaryPhone(c) ? 'text' : 'email');
  const [body, setBody] = useState('');
  const [subject, setSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<any>(null);
  useEffect(() => { if (c?.unread) dispatch({ type: 'contact/read', id: c.id }); }, [c?.id, c?.unread]);
  if (!c) return null;
  const msgs = s.activities.filter((a: any) => a.contactId === c.id && (a.type === 'text' || a.type === 'email') && !isEscrowEmail(a)).sort((a: any, b: any) => a.at.localeCompare(b.at));
  const dest = mode === 'text' ? primaryPhone(c) : primaryEmail(c);
  const live = dataMode === 'ready' && !!dest && !!(mode === 'text' ? comm?.text : comm?.email);
  const blocked = mode === 'text' && optedOut(s, dest);
  const send = async () => {
    if (!body.trim() || blocked || !dest || busy) return;
    if (mode === 'email' && !subject.trim()) { toast('Add a subject'); return; }
    if (!live) {
      dispatch({ type: 'activity/add', activity: act(c.id, mode, body.trim(), { dir: 'out', by: s.me, subject: mode === 'email' ? subject.trim() : undefined }) });
      Linking.openURL(mode === 'text' ? smsUrl(dest, body.trim()) : mailUrl(dest, subject.trim(), body.trim())).catch(() => {});
      setBody(''); setSubject(''); return;
    }
    setBusy(true);
    try { const a = await sendComm(mode, { contactId: c.id, to: dest, body: body.trim(), subject: subject.trim() }); if (a) dispatch({ type: 'activity/add', activity: a }); setBody(''); setSubject(''); }
    catch (e: any) { toast(e.message); }
    setBusy(false);
  };
  let last = '';
  return (
    <>
      <Stack.Screen options={{ title: fullName(c), headerRight: () => (
        <View style={{ flexDirection: 'row', gap: 18 }}>
          {!!primaryPhone(c) && <Pressable onPress={() => dial(c)} hitSlop={8} accessibilityLabel="Call"><Icon name="phone" size={20} color={C.blue} /></Pressable>}
          <Pressable onPress={() => router.push(`/person/${c.id}`)} hitSlop={8} accessibilityLabel="Profile"><Icon name="user" size={21} color={C.blue} /></Pressable>
        </View>
      ) }} />
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={headerH}>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 12, gap: 6 }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })} keyboardDismissMode="interactive">
          {msgs.map((m: any) => {
            const d = dayLabel(m.at); const show = d !== last; last = d;
            const out = m.dir !== 'in';
            return (
              <View key={m.id}>
                {show && <Text style={b.day}>{d}</Text>}
                <View style={[b.bub, out ? b.out : b.in, m.type === 'email' && { borderRadius: 14 }]}>
                  {m.type === 'email' && <Text style={[b.subj, out && { color: '#fff' }]}>✉︎ {m.subject || 'Email'}</Text>}
                  <Body text={m.body || ''} style={[b.txt, out && { color: '#fff' }]} lines={12} />
                  <Text style={[b.time, out && { color: 'rgba(255,255,255,.8)' }]}>{time(m.at)}{m.type === 'text' && out && m.status ? ' · ' + (TEXT_STATUS[m.status] || m.status) : ''}</Text>
                </View>
              </View>
            );
          })}
          {!msgs.length && <Text style={b.empty}>No messages yet with {c.first || fullName(c)}.</Text>}
        </ScrollView>
        <View style={[b.compose, { paddingBottom: Math.max(insets.bottom, 8) }]}>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            {!!primaryPhone(c) && <ModeBtn on={mode === 'text'} label="Text" onPress={() => setMode('text')} />}
            {!!primaryEmail(c) && <ModeBtn on={mode === 'email'} label="Email" onPress={() => setMode('email')} />}
            <Text style={{ fontSize: 12.5, color: C.dim, marginLeft: 4, flexShrink: 1 }} numberOfLines={1}>{dest ? (live ? 'to ' : 'Opens ' + (mode === 'text' ? 'Messages' : 'Mail') + ' · ') + (mode === 'text' ? phoneFmt(dest) : dest) : ''}</Text>
          </View>
          {blocked && <Text style={b.warn}>{c.first || 'They'} replied STOP. Texts are blocked until they text START.</Text>}
          {mode === 'email' && <TextInput style={b.subjIn} placeholder="Subject" placeholderTextColor={C.dim} value={subject} onChangeText={setSubject} />}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <TextInput style={b.input} multiline placeholder={mode === 'text' ? 'Text message' : 'Email'} placeholderTextColor={C.dim} value={body} onChangeText={setBody} />
            <Pressable onPress={send} disabled={!body.trim() || busy || blocked || !dest} style={[b.send, (!body.trim() || busy || blocked || !dest) && { backgroundColor: C.line2 }]} accessibilityLabel="Send"><Icon name="up" size={17} color="#fff" /></Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </>
  );
}

const ModeBtn = ({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) => (
  <Pressable onPress={onPress} style={[b.mode, on && { backgroundColor: C.blueWash, borderColor: C.blue }]}><Text style={{ fontSize: 13, fontWeight: '600', color: on ? C.blueDark : C.muted }}>{label}</Text></Pressable>
);

const b = StyleSheet.create({
  day: { textAlign: 'center', color: C.dim, fontSize: 12.5, fontWeight: '600', marginVertical: 10 },
  bub: { maxWidth: '82%', paddingHorizontal: 13, paddingVertical: 8, borderRadius: 19 },
  in: { alignSelf: 'flex-start', backgroundColor: '#e5e6ea', borderBottomLeftRadius: 6 },
  out: { alignSelf: 'flex-end', backgroundColor: C.blue, borderBottomRightRadius: 6 },
  txt: { fontSize: 16, color: C.text, lineHeight: 21 },
  subj: { fontWeight: '700', fontSize: 13.5, marginBottom: 3, color: C.text },
  time: { fontSize: 11, color: C.dim, marginTop: 3, alignSelf: 'flex-end' },
  empty: { textAlign: 'center', color: C.dim, marginTop: 40 },
  compose: { gap: 8, paddingHorizontal: 10, paddingTop: 8, backgroundColor: C.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  mode: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: C.line2 },
  input: { flex: 1, minHeight: 38, maxHeight: 140, borderRadius: 19, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, paddingHorizontal: 14, paddingTop: 9, paddingBottom: 9, fontSize: 16.5, color: C.text, backgroundColor: '#fafbfc' },
  subjIn: { height: 38, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, paddingHorizontal: 12, fontSize: 16, color: C.text },
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', marginBottom: 1 },
  warn: { backgroundColor: C.warnWash, color: C.warn, padding: 8, borderRadius: 8, overflow: 'hidden', fontSize: 13 },
});
