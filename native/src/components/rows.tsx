import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useData } from '@/lib/data';
import { userName } from '@shared/ctx.js';
import { fullName, primaryPhone, due, dayDiff, time } from '@shared/lib.js';
import { C, Icon } from './ui';
import { dial } from '@/lib/actions';

export function TaskRow({ t, showPerson = true }: { t: any; showPerson?: boolean }) {
  const { s, dispatch } = useData();
  const c = s.contacts.find((x: any) => x.id === t.contactId);
  const d = dayDiff(t.due);
  const toggle = () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); dispatch({ type: 'task/toggle', id: t.id }); };
  return (
    <View style={r.task}>
      <Pressable onPress={toggle} hitSlop={10} style={[r.check, t.done && r.checkOn]} accessibilityRole="checkbox" accessibilityState={{ checked: !!t.done }} accessibilityLabel={t.title}>
        {t.done && <Icon name="check" size={13} color="#fff" />}
      </Pressable>
      <Pressable style={({ pressed }) => [{ flex: 1, minWidth: 0 }, pressed && { opacity: 0.6 }]} onPress={() => (c && showPerson ? router.push(`/person/${c.id}`) : router.push({ pathname: '/task', params: { id: t.id } }))}>
        <Text numberOfLines={1} style={[r.title, t.done && { textDecorationLine: 'line-through', color: C.dim }]}>{t.title}</Text>
        <Text numberOfLines={1} style={r.sub}><Text style={r.type}>{t.type.toUpperCase()}  </Text>{showPerson && c ? fullName(c) : ''}{t.agentId !== s.me ? ' · ' + userName(s, t.agentId) : ''}</Text>
      </Pressable>
      <Text style={[r.due, !t.done && d < 0 && { color: C.bad, fontWeight: '600' }, !t.done && d === 0 && { color: C.blue, fontWeight: '600' }]}>{due(t.due)}</Text>
      {!t.done && c && t.type === 'Call' && !!primaryPhone(c) && (
        <Pressable onPress={() => dial(c)} style={({ pressed }) => [r.call, pressed && { opacity: 0.6 }]} accessibilityLabel={'Call ' + fullName(c)}><Icon name="phone" size={15} color={C.good} /></Pressable>
      )}
    </View>
  );
}

export function ApptRow({ a, showPerson }: { a: any; showPerson?: boolean }) {
  const { s } = useData();
  const c = s.contacts.find((x: any) => x.id === a.contactId);
  return (
    <Pressable style={({ pressed }) => [r.appt, pressed && { backgroundColor: '#f4f5f7' }]} onPress={() => c && router.push(`/person/${c.id}`)}>
      <Text style={r.apptT}>{time(a.start)}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={r.title}>{a.title}</Text>
        {!!([showPerson && c ? fullName(c) : '', a.location].filter(Boolean).join(' · ')) && <Text numberOfLines={1} style={r.sub}>{[showPerson && c ? fullName(c) : '', a.location].filter(Boolean).join(' · ')}</Text>}
      </View>
    </Pressable>
  );
}

const r = StyleSheet.create({
  task: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 14, minHeight: 62, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: C.good, borderColor: C.good },
  title: { fontSize: 15.5, fontWeight: '500', color: C.text },
  sub: { fontSize: 13, color: C.muted, marginTop: 2 },
  type: { fontSize: 11, fontWeight: '700', color: C.dim, letterSpacing: 0.4 },
  due: { fontSize: 13, color: C.muted },
  call: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.goodWash, alignItems: 'center', justifyContent: 'center' },
  appt: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  apptT: { width: 72, fontWeight: '600', color: C.blue, fontSize: 14.5 },
});
