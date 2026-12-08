// Add a task (optionally for a person), or edit one (params.id).
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '@/lib/data';
import { TASK_TYPES, DAY, iso, uid, startOfDay, fullName, dayDiff } from '@shared/lib.js';
import { C, Chip, Button } from '@/components/ui';
import { Field, Group } from '@/components/form';

const WHEN: [number, string][] = [[0, 'Today'], [1, 'Tomorrow'], [3, 'In 3 days'], [7, 'Next week'], [30, 'In a month']];
const at = (days: number, h = 9) => { const d = new Date(startOfDay() + days * DAY); d.setHours(h, 0, 0, 0); return iso(d); };

export default function Task() {
  const { id, contactId } = useLocalSearchParams<{ id?: string; contactId?: string }>();
  const { s, dispatch, toast } = useData();
  const edit = id ? s.tasks.find((t: any) => t.id === id) : null;
  const cid = edit?.contactId || contactId || null;
  const c = cid ? s.contacts.find((x: any) => x.id === cid) : null;
  const [title, setTitle] = useState(edit?.title || '');
  const [type, setType] = useState(edit?.type || 'Call');
  const [days, setDays] = useState<number>(edit ? Math.max(0, dayDiff(edit.due)) : 0);
  const ok = !!title.trim();
  const save = () => {
    if (!ok) return;
    const dueAt = edit && dayDiff(edit.due) === days ? edit.due : at(days, edit ? new Date(edit.due).getHours() : 9);
    dispatch({ type: 'task/save', task: { ...(edit || { id: uid('t'), done: false, contactId: cid, agentId: c?.agentId || s.me }), title: title.trim(), type, due: dueAt } });
    toast(edit ? 'Task saved' : 'Task added'); router.back();
  };
  const del = () => Alert.alert('Delete this task?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'task/delete', id: edit.id }); router.back(); } }]);
  return (
    <>
      <Stack.Screen options={{ title: edit ? 'Task' : 'New task', headerLeft: () => <Pressable onPress={() => router.back()} hitSlop={10}><Text style={{ color: C.blue, fontSize: 17 }}>Cancel</Text></Pressable>, headerRight: () => <Pressable onPress={save} disabled={!ok} hitSlop={10}><Text style={{ color: ok ? C.blue : C.dim, fontSize: 17, fontWeight: '700' }}>Save</Text></Pressable> }} />
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <Group>
          <Field label="Task" value={title} onChangeText={setTitle} placeholder={c ? `Call ${c.first || ''} about…` : 'What needs doing?'} autoFocus={!edit} />
          {c && <Field label="Person" value={fullName(c)} editable={false} />}
        </Group>
        <Group title="Type"><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12 }}>{TASK_TYPES.map((t: string) => <Chip key={t} label={t} on={type === t} onPress={() => setType(t)} />)}</View></Group>
        <Group title="Due"><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12 }}>{WHEN.map(([d, l]) => <Chip key={l} label={l} on={days === d} onPress={() => setDays(d)} />)}{!WHEN.some(([d]) => d === days) && <Chip label={'In ' + days + ' days'} on onPress={() => {}} />}</View></Group>
        {edit && <Button title={edit.done ? 'Mark not done' : 'Mark done'} kind="secondary" onPress={() => { dispatch({ type: 'task/toggle', id: edit.id }); router.back(); }} style={{ marginBottom: 12 }} />}
        {edit && <Button title="Delete task" kind="danger" onPress={del} />}
      </ScrollView>
    </>
  );
}
