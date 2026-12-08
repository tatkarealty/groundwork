import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '@/lib/data';
import { DAY, sameDay, startOfDay } from '@shared/lib.js';
import { C, Card, Empty, SectionTitle } from '@/components/ui';
import { ApptRow } from '@/components/rows';
import { dayLabel } from '@/components/timeline';

export default function Calendar() {
  const { s } = useData();
  const [days, setDays] = useState(14);
  const start = startOfDay();
  const list: { d: number; ap: any[]; tk: number }[] = [];
  for (let i = 0; i < days; i++) {
    const d = start + i * DAY;
    const ap = s.appts.filter((a: any) => sameDay(a.start, d)).sort((a: any, b: any) => a.start.localeCompare(b.start));
    const tk = s.tasks.filter((t: any) => !t.done && t.agentId === s.me && sameDay(t.due, d)).length;
    if (i === 0 || ap.length || tk) list.push({ d, ap, tk });
  }
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingTop: 0 }}>
      {list.map(({ d, ap, tk }) => (
        <View key={d}>
          <SectionTitle right={tk ? <Pressable onPress={() => router.navigate('/tasks')}><Text style={{ color: C.blue }}>{tk} {tk === 1 ? 'task' : 'tasks'}</Text></Pressable> : undefined}>{dayLabel(d)}</SectionTitle>
          <Card>{ap.length ? ap.map((a) => <ApptRow key={a.id} a={a} showPerson />) : <Empty small>No appointments.</Empty>}</Card>
        </View>
      ))}
      <Pressable onPress={() => setDays(days + 30)} style={{ padding: 14, alignItems: 'center' }}><Text style={{ color: C.blue, fontWeight: '600' }}>Show more days</Text></Pressable>
    </ScrollView>
  );
}
