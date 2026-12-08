import React, { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '@/lib/data';
import { fullName, stamp } from '@shared/lib.js';
import { isEscrowEmail } from '@shared/comm.js';
import { Avatar, C, Empty, Icon, Segmented } from '@/components/ui';

export default function Inbox() {
  const { s, refresh } = useData();
  const [tab, setTab] = useState('all');
  const [pulling, setPulling] = useState(false);
  const lastBy = new Map<string, any>();
  for (const m of s.activities) {
    if ((m.type !== 'text' && m.type !== 'email') || isEscrowEmail(m)) continue;
    const p = lastBy.get(m.contactId); if (!p || m.at > p.at) lastBy.set(m.contactId, m);
  }
  const threads = [...lastBy.entries()].map(([id, last]) => ({ c: s.contacts.find((x: any) => x.id === id), last }))
    .filter((t) => t.c && (tab === 'all' || (tab === 'unread' ? t.c.unread : t.c.agentId === s.me)))
    .sort((a, b) => b.last.at.localeCompare(a.last.at));
  return (
    <FlatList
      data={threads}
      keyExtractor={(t) => t.c.id}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}
      ListHeaderComponent={<View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 }}><Segmented value={tab} onChange={setTab} options={[['all', 'All'], ['unread', 'Unread'], ['mine', 'Mine']]} /></View>}
      renderItem={({ item: { c, last } }) => (
        <Pressable onPress={() => router.push(`/chat/${c.id}`)} style={({ pressed }) => [st.row, pressed && { backgroundColor: '#f4f5f7' }]}>
          {c.unread ? <View style={st.dot} /> : <View style={{ width: 9 }} />}
          <Avatar c={c} size={46} />
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text numberOfLines={1} style={[st.name, c.unread && { fontWeight: '700' }]}>{fullName(c)}</Text>
              <Text style={st.when}>{stamp(last.at)}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name={last.type === 'text' ? 'text' : 'mail'} size={12} color={C.dim} />
              <Text numberOfLines={2} style={[st.prev, c.unread && { color: C.text }]}>{last.dir === 'out' ? 'You: ' : ''}{last.subject ? last.subject + ' — ' : ''}{last.body}</Text>
            </View>
          </View>
        </Pressable>
      )}
      ItemSeparatorComponent={() => <View style={st.sep} />}
      ListEmptyComponent={<Empty>No conversations{tab !== 'all' ? ' here' : ' yet'}.</Empty>}
      style={{ backgroundColor: C.bg }}
    />
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingRight: 16, paddingLeft: 8, backgroundColor: C.card },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.blue },
  name: { flex: 1, fontSize: 16.5, fontWeight: '600', color: C.text },
  when: { fontSize: 13, color: C.dim },
  prev: { flex: 1, fontSize: 14.5, color: C.muted, lineHeight: 19 },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginLeft: 82 },
});
