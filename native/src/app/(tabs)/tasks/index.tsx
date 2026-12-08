import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { useData } from '@/lib/data';
import { dayDiff } from '@shared/lib.js';
import { C, Card, Chip, Empty, Icon, SectionTitle, Segmented, Button } from '@/components/ui';
import { TaskRow } from '@/components/rows';

const GROUPS: [string, (d: number) => boolean][] = [['Overdue', (d) => d < 0], ['Today', (d) => d === 0], ['Tomorrow', (d) => d === 1], ['Next 7 days', (d) => d > 1 && d <= 7], ['Later', (d) => d > 7]];

export default function Tasks() {
  const { s, refresh } = useData();
  const [view, setView] = useState('open');
  const [mine, setMine] = useState(true);
  const [pulling, setPulling] = useState(false);
  const all = s.tasks.filter((t: any) => (view === 'open' ? !t.done : t.done) && (!mine || t.agentId === s.me));
  const calls = all.filter((t: any) => view === 'open' && t.type === 'Call' && dayDiff(t.due) <= 0 && t.contactId);
  const groups = view === 'open' ? GROUPS.map(([l, f]) => [l, all.filter((t: any) => f(dayDiff(t.due))).sort((a: any, b: any) => a.due.localeCompare(b.due))] as const)
    : [['Completed', [...all].sort((a: any, b: any) => (b.doneAt || '').localeCompare(a.doneAt || '')).slice(0, 100)] as const];
  return (
    <>
      <Stack.Screen options={{ headerRight: () => <Pressable onPress={() => router.push('/task')} hitSlop={10} accessibilityLabel="Add task"><Icon name="plus" size={22} color={C.blue} /></Pressable> }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingTop: 4 }} refreshControl={<RefreshControl refreshing={pulling} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
        <Segmented value={view} onChange={setView} options={[['open', 'To do'], ['done', 'Done']]} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
          <Text style={{ color: C.dim, fontSize: 13.5 }}>Showing</Text>
          <Chip label="Mine" on={mine} onPress={() => setMine(true)} />
          <Chip label="Everyone" on={!mine} onPress={() => setMine(false)} />
        </View>
        {calls.length > 0 && <Button title={`Call list (${calls.length} due)`} icon="phone" kind="good" style={{ marginTop: 14 }} onPress={() => router.push({ pathname: '/person/[id]', params: { id: calls.sort((a: any, b: any) => a.due.localeCompare(b.due))[0].contactId } })} />}
        {groups.map(([label, ts]) => ts.length ? (
          <View key={label}>
            <SectionTitle tone={label === 'Overdue' ? 'bad' : undefined} right={<Text style={{ color: C.dim }}>{ts.length}</Text>}>{label}</SectionTitle>
            <Card>{ts.slice(0, 150).map((t: any) => <TaskRow key={t.id} t={t} />)}</Card>
          </View>
        ) : null)}
        {!all.length && <Empty>{view === 'open' ? 'You’re all caught up.' : 'Nothing completed yet.'}</Empty>}
      </ScrollView>
    </>
  );
}
