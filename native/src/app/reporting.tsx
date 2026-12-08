// Reporting: the website's numbers, laid out for a phone.
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useData } from '@/lib/data';
import { allDeals } from '@shared/ctx.js';
import { SOURCES, money, daysSince } from '@shared/lib.js';
import { C, Card, Chip, SectionTitle } from '@/components/ui';
import { Tiles } from '@/components/list';

const RANGES: [string, string][] = [['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['ytd', 'Year to date']];
const STATS: [string, string][] = [['leads', 'New leads'], ['calls', 'Calls'], ['convos', 'Conversations'], ['texts', 'Texts'], ['emails', 'Emails'], ['notes', 'Notes'], ['appts', 'Appointments'], ['done', 'Tasks done']];
const ACTIVE = ['Appointment Set', 'Met', 'Touring Homes', 'Writing Offers', 'Listing Agreement', 'Active Listing', 'Under Contract', 'Closed'];
const fmtMin = (m: number | null) => (m == null ? '—' : m < 60 ? Math.round(m) + ' min' : m < 1440 ? (m / 60).toFixed(1) + ' hr' : (m / 1440).toFixed(1) + ' days');

export default function Reporting() {
  const { s } = useData();
  const [range, setRange] = useState('30');
  const days = range === 'ytd' ? Math.ceil((Date.now() - new Date(new Date().getFullYear(), 0, 1).getTime()) / 864e5) : Number(range);
  const inRange = (t: string) => !!t && daysSince(t) < days;
  const acts = s.activities.filter((a: any) => inRange(a.at));
  const agents = s.users.map((u: any) => {
    const mine = acts.filter((a: any) => a.by === u.id);
    return { u, calls: mine.filter((a: any) => a.type === 'call').length, convos: mine.filter((a: any) => a.type === 'call' && a.outcome === 'Talked').length,
      texts: mine.filter((a: any) => a.type === 'text' && a.dir === 'out').length, emails: mine.filter((a: any) => a.type === 'email' && a.dir === 'out').length,
      notes: mine.filter((a: any) => a.type === 'note').length, appts: s.appts.filter((p: any) => p.agentId === u.id && inRange(p.start)).length,
      done: s.tasks.filter((t: any) => t.agentId === u.id && t.done && inRange(t.doneAt)).length, leads: s.contacts.filter((c: any) => c.agentId === u.id && inRange(c.created)).length } as any;
  });
  const leads = s.contacts.filter((c: any) => inRange(c.created));
  const deals = allDeals(s, { commercial: true });
  const sources = [...new Set([...SOURCES, ...s.contacts.map((c: any) => c.source)])].map((src: any) => {
    const ls = leads.filter((c: any) => c.source === src); const all = s.contacts.filter((c: any) => c.source === src);
    const closed = deals.filter((d: any) => d.stage === 'Closed' && all.some((c: any) => c.id === d.contactId));
    return { src, n: ls.length, contacted: ls.filter((c: any) => c.lastComm).length, appts: ls.filter((c: any) => s.appts.some((p: any) => p.contactId === c.id)).length,
      active: all.filter((c: any) => ACTIVE.includes(c.stage)).length, closed: closed.length, vol: closed.reduce((t: number, d: any) => t + (d.price || 0), 0) };
  }).filter((r) => r.n || r.closed || r.active).sort((a, b) => b.n - a.n);
  const maxN = Math.max(1, ...sources.map((r) => r.n));
  const firstTouch = (c: any) => s.activities.filter((a: any) => a.contactId === c.id && a.by && ['call', 'text', 'email'].includes(a.type) && a.dir !== 'in').map((a: any) => a.at).sort()[0];
  const speeds = leads.map((c: any) => { const f = firstTouch(c); return f ? (new Date(f).getTime() - new Date(c.created).getTime()) / 6e4 : null; }).filter((x: any) => x != null && x >= 0).sort((a: number, b: number) => a - b);
  const median = speeds.length ? speeds[Math.floor(speeds.length / 2)] : null;
  const closed = deals.filter((d: any) => d.stage === 'Closed' && inRange(d.closeDate));
  const pending = deals.filter((d: any) => d.stage === 'Pending');
  const gci = (ds: any[]) => ds.reduce((t, d) => t + (d.price || 0) * (d.commissionPct || 0) / 100, 0);
  const vol = (ds: any[]) => ds.reduce((t, d) => t + (d.price || 0), 0);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 40 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 14 }}>
        {RANGES.map(([k, l]) => <Chip key={k} label={l} on={range === k} onPress={() => setRange(k)} />)}
      </ScrollView>
      <Tiles items={[
        { label: 'New leads', value: leads.length, sub: `${leads.filter((c: any) => c.lastComm).length} contacted` },
        { label: 'Speed to lead', value: fmtMin(median), sub: 'Median time to first call, text or email' },
        { label: 'Closed', value: money(vol(closed)), sub: `${money(gci(closed))} GCI · ${closed.length} deals`, tone: 'good' },
        { label: 'Pending now', value: money(vol(pending)), sub: `${money(gci(pending))} GCI · ${pending.length} deals` },
      ]} />

      <SectionTitle>Agent activity</SectionTitle>
      {agents.map((r: any) => (
        <Card key={r.u.id} style={{ padding: 14 }}>
          <Text style={st.agent}>{r.u.name}</Text>
          <View style={st.grid}>{STATS.map(([k, l]) => <View key={k} style={st.cell}><Text style={st.n}>{r[k]}</Text><Text style={st.l} numberOfLines={1}>{l}</Text></View>)}</View>
        </Card>
      ))}

      <SectionTitle>Lead sources</SectionTitle>
      <Card>
        {sources.length ? sources.map((r, i) => (
          <View key={r.src} style={[st.src, i > 0 && st.sep]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={[st.agent, { flex: 1, fontSize: 15.5 }]} numberOfLines={1}>{r.src}</Text>
              <Text style={st.big}>{r.n}</Text>
            </View>
            <View style={st.bar}><View style={[st.fill, { width: `${(r.n / maxN) * 100}%` }]} /></View>
            <Text style={st.l}>{r.n ? Math.round((r.contacted / r.n) * 100) + '% contacted · ' : ''}{r.appts} got appt · {r.active} clients · {r.closed} closed{r.vol ? ' · ' + money(r.vol) : ''}</Text>
          </View>
        )) : <Text style={{ padding: 14, color: C.dim }}>No leads in this range.</Text>}
      </Card>
      <Text style={[st.l, { paddingHorizontal: 4 }]}>Leads are counted in the range. Clients and closings are all-time for each source.</Text>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  agent: { fontSize: 16, fontWeight: '600', color: C.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  cell: { width: '25%', paddingVertical: 6 },
  n: { fontSize: 19, fontWeight: '700', color: C.text },
  l: { fontSize: 12, color: C.dim, marginTop: 1 },
  src: { padding: 14, gap: 6 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  big: { fontSize: 17, fontWeight: '700', color: C.text },
  bar: { height: 6, borderRadius: 3, backgroundColor: '#e8eaee', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: C.blue },
});
