// "How did it go?" after a call from the Phone app.
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '@/lib/data';
import { act } from '@shared/store.js';
import { CALL_OUTCOMES, DAY, iso, uid, startOfDay, fullName } from '@shared/lib.js';
import { C, Chip } from '@/components/ui';

const FOLLOW: [number | null, string][] = [[null, 'None'], [1, 'Tomorrow'], [3, 'In 3 days'], [7, 'Next week']];

export default function LogCall() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, dispatch, toast } = useData();
  const c = s.contacts.find((x: any) => x.id === id);
  const [outcome, setOutcome] = useState('');
  const [note, setNote] = useState('');
  const [follow, setFollow] = useState<number | null>(null);
  if (!c) return null;
  const save = () => {
    if (!outcome) return;
    dispatch({ type: 'activity/add', activity: act(c.id, 'call', note.trim() || outcome, { outcome, dir: 'out', by: s.me }) });
    if (follow != null) { const d = new Date(startOfDay() + follow * DAY); d.setHours(10, 0, 0, 0); dispatch({ type: 'task/save', task: { id: uid('t'), title: outcome === 'Talked' ? 'Follow up' : 'Try calling again', type: 'Call', due: iso(d), contactId: c.id, done: false, agentId: c.agentId || s.me } }); }
    toast('Call logged'); router.back();
  };
  return (
    <>
      <Stack.Screen options={{ title: 'Call with ' + (c.first || fullName(c)), headerLeft: () => <Pressable onPress={() => router.back()} hitSlop={10}><Text style={l.link}>Skip</Text></Pressable>, headerRight: () => <Pressable onPress={save} disabled={!outcome} hitSlop={10}><Text style={[l.link, { fontWeight: '700' }, !outcome && { color: C.dim }]}>Save</Text></Pressable> }} />
      <ScrollView style={{ flex: 1, backgroundColor: C.card }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <Text style={l.h}>How did it go?</Text>
        <View style={l.opts}>{CALL_OUTCOMES.map((o: string) => <Chip key={o} label={o} on={outcome === o} onPress={() => setOutcome(o)} />)}</View>
        <TextInput style={l.note} multiline value={note} onChangeText={setNote} placeholder="Notes (optional)" placeholderTextColor={C.dim} textAlignVertical="top" />
        <Text style={l.h}>Follow up</Text>
        <View style={l.opts}>{FOLLOW.map(([v, t]) => <Chip key={t} label={t} on={follow === v} onPress={() => setFollow(v)} />)}</View>
      </ScrollView>
    </>
  );
}

const l = StyleSheet.create({
  link: { color: C.blue, fontSize: 17 },
  h: { fontSize: 14, fontWeight: '700', color: C.muted, marginBottom: 10, marginTop: 6 },
  opts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 },
  note: { minHeight: 110, fontSize: 16.5, color: C.text, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, borderRadius: 12, padding: 12, marginBottom: 18 },
});
