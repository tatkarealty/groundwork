import React, { useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { useData } from '@/lib/data';
import { SMART, listTest, lastActivity, userName } from '@shared/ctx.js';
import { fullName, primaryPhone, ago } from '@shared/lib.js';
import { Avatar, C, Chip, Empty, Icon, StagePill } from '@/components/ui';
import { dial } from '@/lib/actions';

const QUICK = ['all', 'hot', 'new', 'back', 'appts', 'clients', 'escrow', 'mine', 'notask'];

export default function People() {
  const { s } = useData();
  const [list, setList] = useState('all');
  const [q, setQ] = useState('');
  const lists = QUICK.map((id) => SMART.find((l: any) => l.id === id)).filter(Boolean);
  const counts = useMemo(() => Object.fromEntries(lists.map((l: any) => [l.id, l.id === 'all' ? 0 : s.contacts.filter((c: any) => l.test(c, s)).length])), [s.contacts, s.activities, s.tasks]);
  const needle = q.trim().toLowerCase(), nd = needle.replace(/\D/g, '');
  const rows = useMemo(() => {
    const test = listTest(s, list);
    return s.contacts
      .filter((c: any) => (needle ? c.stage !== 'Trash' : test(c)))
      .filter((c: any) => !needle || fullName(c).toLowerCase().includes(needle) || (c.emails || []).some((e: any) => e.v.toLowerCase().includes(needle)) || (nd.length >= 3 && (c.phones || []).some((p: any) => p.v.replace(/\D/g, '').includes(nd))))
      .sort((a: any, b: any) => (lastActivity(s, b.id) || b.created || '').localeCompare(lastActivity(s, a.id) || a.created || ''));
  }, [s.contacts, s.activities, list, needle]);
  const desc = !needle && SMART.find((l: any) => l.id === list)?.desc;
  return (
    <>
      <Stack.Screen options={{ headerRight: () => <Pressable onPress={() => router.push('/new-person')} hitSlop={10} accessibilityLabel="Add person"><Icon name="plus" size={22} color={C.blue} /></Pressable> }} />
      <FlatList
        data={rows}
        keyExtractor={(c: any) => c.id}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={20}
        ListHeaderComponent={
          <View>
            <View style={s1.search}>
              <Icon name="search" size={16} color={C.dim} />
              <TextInput style={s1.searchIn} placeholder="Search name, phone or email" placeholderTextColor={C.dim} value={q} onChangeText={setQ} clearButtonMode="while-editing" autoCorrect={false} returnKeyType="search" />
            </View>
            {!needle && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s1.chips}>
                {lists.map((l: any) => <Chip key={l.id} label={l.label} on={list === l.id} count={counts[l.id]} onPress={() => setList(l.id)} />)}
              </ScrollView>
            )}
            {!!desc && <Text style={s1.desc}>{desc}</Text>}
          </View>
        }
        renderItem={({ item: c }) => <PersonRow c={c} me={s.me} agent={userName(s, c.agentId)} />}
        ItemSeparatorComponent={() => <View style={s1.sep} />}
        ListEmptyComponent={<Empty>{needle ? 'No one matches that.' : 'Nobody on this list right now.'}</Empty>}
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    </>
  );
}

export function PersonRow({ c, me, agent }: { c: any; me: string; agent: string }) {
  const phone = primaryPhone(c);
  return (
    <View style={s1.row}>
      <Pressable style={({ pressed }) => [s1.rowMain, pressed && { opacity: 0.6 }]} onPress={() => router.push(`/person/${c.id}`)}>
        <Avatar c={c} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text numberOfLines={1} style={[s1.name, c.unread && { fontWeight: '700' }]}>{fullName(c)}</Text>
            {c.unread && <View style={s1.dot} />}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <StagePill stage={c.stage} />
            <Text numberOfLines={1} style={[s1.sub, !c.lastComm && { color: C.bad }]}>{c.lastComm ? 'Contacted ' + ago(c.lastComm).toLowerCase() : 'Not contacted'}{c.agentId !== me ? ' · ' + agent : ''}</Text>
          </View>
        </View>
      </Pressable>
      {!!phone && <Pressable onPress={() => dial(c)} style={({ pressed }) => [s1.call, pressed && { opacity: 0.6 }]} accessibilityLabel={'Call ' + fullName(c)}><Icon name="phone" size={17} color={C.good} /></Pressable>}
    </View>
  );
}

const s1 = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 4, paddingHorizontal: 12, height: 40, borderRadius: 11, backgroundColor: '#e4e6ea' },
  searchIn: { flex: 1, fontSize: 16.5, color: C.text },
  chips: { gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 },
  desc: { marginHorizontal: 18, marginTop: 4, marginBottom: 4, fontSize: 13, color: C.dim, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, paddingRight: 12 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 16, paddingRight: 8 },
  name: { fontSize: 16.5, fontWeight: '600', color: C.text, flexShrink: 1 },
  sub: { fontSize: 13.5, color: C.muted, flexShrink: 1 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.blue },
  call: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.goodWash, alignItems: 'center', justifyContent: 'center' },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginLeft: 70 },
});
