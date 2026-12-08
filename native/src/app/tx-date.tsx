// Set or clear one key date on a transaction file.
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, Text } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '@/lib/data';
import { DATE_LABELS } from '@shared/txdata.js';
import { dateInput } from '@shared/lib.js';
import { Button, C, Card } from '@/components/ui';
import { txDatePatch, ymdDate } from '@/lib/tx';

export default function TxDate() {
  const { id, k } = useLocalSearchParams<{ id: string; k: string }>();
  const { s, dispatch, toast, account } = useData();
  const tx = (s.transactions || []).find((t: any) => t.id === id);
  const cur: string | undefined = tx?.dates?.[k];
  const [d, setD] = useState<Date>(cur ? ymdDate(cur) : new Date());
  if (!tx) return null;
  const put = (v: string | null) => {
    const { patch, log, toast: msg } = txDatePatch(tx, k, v);
    dispatch({ type: 'tx/save', tx: { ...tx, ...patch }, log, by: account?.name || null });
    toast(msg); router.back();
  };
  return (
    <>
      <Stack.Screen options={{ title: DATE_LABELS[k] || 'Date', headerLeft: () => <Pressable onPress={() => router.back()} hitSlop={10}><Text style={{ color: C.blue, fontSize: 17 }}>Cancel</Text></Pressable>, headerRight: () => <Pressable onPress={() => put(dateInput(d))} hitSlop={10}><Text style={{ color: C.blue, fontSize: 17, fontWeight: '700' }}>Save</Text></Pressable> }} />
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 16 }}>
        <Card style={{ padding: 8 }}>
          {Platform.OS === 'web'
            ? <input type="date" value={dateInput(d)} onChange={(e: any) => e.target.value && setD(ymdDate(e.target.value))} style={{ fontSize: 17, padding: 10, border: 0 }} />
            : <DateTimePicker value={d} mode="date" display="inline" onChange={(_, v) => v && setD(v)} accentColor={C.blue} />}
        </Card>
        <Text style={{ color: C.muted, fontSize: 13.5, paddingHorizontal: 4 }}>Groundwork keeps a reminder task in step with this date.{k === 'acceptance' ? ' Setting acceptance also fills in the inspection period and LSU (10 days) if they’re empty.' : ''}</Text>
        {cur && <Button title="Clear date" kind="danger" onPress={() => put(null)} />}
      </ScrollView>
    </>
  );
}
