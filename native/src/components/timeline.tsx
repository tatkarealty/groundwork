import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useData } from '@/lib/data';
import { userName } from '@shared/ctx.js';
import { time, dayDiff } from '@shared/lib.js';
import { isEscrowEmail, TEXT_STATUS } from '@shared/comm.js';
import { C, Empty, Icon, Pill } from './ui';

const ICON: Record<string, string> = { call: 'phone', text: 'text', email: 'mail', note: 'note', appt: 'appt', stage: 'stage', lead: 'lead', plan: 'plan', deal: 'deal' };
const TINT: Record<string, [string, string]> = { call: [C.goodWash, C.good], text: [C.blueWash, C.blue], email: [C.blueWash, C.blue], note: [C.warnWash, C.warn] };
const LABEL: Record<string, any> = { call: 'Call', text: (a: any) => (a.dir === 'in' ? 'Text received' : 'Text sent'), email: (a: any) => (a.dir === 'in' ? 'Email received' : 'Email sent'), note: 'Note', appt: 'Appointment', stage: 'Stage change', deal: 'Deal', plan: 'Action plan', lead: 'New inquiry' };
export const dayLabel = (t: any) => { const d = dayDiff(t); return d === 0 ? 'Today' : d === -1 ? 'Yesterday' : d === 1 ? 'Tomorrow' : new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); };

export function Timeline({ c }: { c: any }) {
  const { s } = useData();
  const [n, setN] = useState(30);
  const acts = s.activities.filter((a: any) => a.contactId === c.id).sort((a: any, b: any) => b.at.localeCompare(a.at));
  let last = '';
  return (
    <View style={{ paddingTop: 6 }}>
      {acts.slice(0, n).map((a: any) => {
        const d = dayLabel(a.at); const show = d !== last; last = d;
        const l = LABEL[a.type]; const label = isEscrowEmail(a) ? 'Open-escrow email' : typeof l === 'function' ? l(a) : l || a.type;
        const [bg, fg] = TINT[a.type] || ['#eef0f2', C.muted];
        return (
          <View key={a.id}>
            {show && <Text style={t.day}>{d}</Text>}
            <View style={t.item}>
              <View style={[t.ic, { backgroundColor: bg }]}><Icon name={ICON[a.type] || 'note'} size={14} color={fg} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={t.line}>
                  <Text style={t.label}>{label}</Text>
                  {!!a.outcome && <Pill tone={a.outcome === 'Talked' ? 'good' : ''}>{a.outcome}</Pill>}
                  {a.type === 'text' && a.sent && !!a.status && <Pill tone={['failed', 'undelivered'].includes(a.status) ? 'warn' : ''}>{TEXT_STATUS[a.status] || a.status}</Pill>}
                  <View style={{ flex: 1 }} />
                  <Text style={t.time}>{time(a.at)}</Text>
                </View>
                {!!a.subject && <Text style={t.subj}>{a.subject}</Text>}
                {!!a.body && a.body !== a.outcome && <Body text={a.body} />}
                {!!a.by && a.dir !== 'in' && a.by !== s.me && <Text style={t.by}>{userName(s, a.by)}</Text>}
              </View>
            </View>
          </View>
        );
      })}
      {acts.length > n && <Pressable onPress={() => setN(n + 50)} style={{ padding: 14, alignItems: 'center' }}><Text style={{ color: C.blue, fontWeight: '600' }}>Show older</Text></Pressable>}
      {!acts.length && <Empty>No activity yet. Call, text or add a note above.</Empty>}
    </View>
  );
}

export function Body({ text, style, lines = 6 }: { text: string; style?: any; lines?: number }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 280 || text.split('\n').length > lines;
  return (
    <Pressable onPress={() => long && setOpen(!open)} disabled={!long}>
      <Text style={[t.body, style]} numberOfLines={open || !long ? undefined : lines}>{text}</Text>
      {long && <Text style={[t.more, style && { color: style.color, opacity: 0.8 }]}>{open ? 'Show less' : 'Show more'}</Text>}
    </Pressable>
  );
}

const t = StyleSheet.create({
  day: { marginTop: 16, marginBottom: 8, marginLeft: 4, fontSize: 12.5, fontWeight: '700', color: C.dim, textTransform: 'uppercase', letterSpacing: 0.5 },
  item: { flexDirection: 'row', gap: 10, padding: 12, marginBottom: 8, backgroundColor: C.card, borderRadius: 14 },
  ic: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28 },
  label: { fontSize: 14.5, fontWeight: '600', color: C.text },
  time: { fontSize: 12.5, color: C.dim },
  subj: { fontWeight: '600', color: C.text, marginTop: 2, fontSize: 15 },
  body: { fontSize: 15, color: C.text, lineHeight: 21, marginTop: 2 },
  more: { color: C.blue, fontSize: 13.5, marginTop: 3, fontWeight: '500' },
  by: { fontSize: 12.5, color: C.dim, marginTop: 4 },
});
