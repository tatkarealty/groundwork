// Today at a glance: the same numbers and lists as the website's dashboard.
import React, { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '@/lib/data';
import { userName, canReview, reviewQueue, allDeals } from '@shared/ctx.js';
import { reviewDaysLeft } from '@shared/txdata.js';
import { fullName, money, shortDate, dayDiff, daysSince, sameDay, stamp } from '@shared/lib.js';
import { Avatar, C, Card, Empty, SectionTitle } from '@/components/ui';
import { Row, Tiles } from '@/components/list';
import { TaskRow, ApptRow } from '@/components/rows';

const minsSince = (t: string) => { const m = Math.round((Date.now() - new Date(t).getTime()) / 6e4); return m < 60 ? m + ' min' : m < 1440 ? Math.round(m / 60) + ' hr' : Math.round(m / 1440) + ' days'; };

export default function Dashboard() {
  const { s, account, external, refresh } = useData();
  const [pulling, setPulling] = useState(false);
  const me = s.users.find((u: any) => u.id === s.me);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const week = (t: string) => daysSince(t) <= 6;
  const mine = (x: any) => x.agentId === s.me;
  const newLeads = s.contacts.filter((c: any) => week(c.created) && c.stage !== 'Trash');
  const waiting = s.contacts.filter((c: any) => c.stage === 'Lead' && !c.lastComm).sort((a: any, b: any) => a.created.localeCompare(b.created));
  const calls = s.activities.filter((a: any) => a.type === 'call' && week(a.at) && a.by === s.me);
  const talked = calls.filter((a: any) => a.outcome === 'Talked').length;
  const appts = s.appts.filter((a: any) => mine(a) && dayDiff(a.start) >= 0 && dayDiff(a.start) <= 6);
  const todayAppts = s.appts.filter((a: any) => mine(a) && sameDay(a.start, Date.now())).sort((a: any, b: any) => a.start.localeCompare(b.start));
  const pending = allDeals(s, { commercial: true }).filter((d: any) => d.stage === 'Pending').sort((a: any, b: any) => (a.closeDate || 'z').localeCompare(b.closeDate || 'z'));
  const dueNow = s.tasks.filter((t: any) => !t.done && mine(t) && dayDiff(t.due) <= 0).sort((a: any, b: any) => a.due.localeCompare(b.due));
  const unread = s.contacts.filter((c: any) => c.unread);
  const docs = canReview(account) ? reviewQueue(s, account, external).sort((a: any, b: any) => a.submittedAt.localeCompare(b.submittedAt)) : [];
  const vol = pending.reduce((t: number, d: any) => t + (d.price || 0), 0);
  const gci = pending.reduce((t: number, d: any) => t + (d.price || 0) * (d.commissionPct || 0) / 100, 0);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={pulling} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
      <Text style={{ fontSize: 22, fontWeight: '700', color: C.text }}>{greet}{me ? ', ' + me.name.split(' ')[0] : ''}</Text>
      <Text style={{ color: C.muted, marginBottom: 14 }}>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
      <Tiles items={[
        { label: 'New leads · 7 days', value: newLeads.length, sub: waiting.length ? `${waiting.length} waiting on first contact` : 'All contacted', tone: waiting.length ? undefined : undefined, onPress: () => router.push('/people') },
        { label: 'My calls · 7 days', value: calls.length, sub: `${talked} conversations` },
        { label: 'Appts · next 7 days', value: appts.length, sub: todayAppts.length ? `${todayAppts.length} today` : 'None today', onPress: () => router.push('/calendar') },
        { label: 'Pending', value: money(vol), sub: `${money(gci)} GCI · ${pending.length} deals`, onPress: () => router.push('/deals') },
      ]} />

      <SectionTitle right={<Text style={{ color: C.dim, fontSize: 13 }}>{dueNow.length ? dueNow.length + ' to do' : 'All clear'}</Text>}>My tasks due</SectionTitle>
      {dueNow.length ? <Card>{dueNow.slice(0, 8).map((t: any) => <TaskRow key={t.id} t={t} />)}</Card> : <Card><Empty small>Nothing due.</Empty></Card>}
      {dueNow.length > 8 && <Row first title={`All ${dueNow.length} tasks`} tone="blue" onPress={() => router.push('/tasks')} />}

      <SectionTitle>Today’s appointments</SectionTitle>
      {todayAppts.length ? <Card>{todayAppts.map((a: any) => <ApptRow key={a.id} a={a} showPerson />)}</Card> : <Card><Empty small>No appointments today.</Empty></Card>}

      {docs.length > 0 && <>
        <SectionTitle right={<Text style={{ color: C.dim, fontSize: 13 }}>{docs.length} waiting</Text>}>Documents to review</SectionTitle>
        <Card>{docs.slice(0, 6).map((d: any, i: number) => { const tx = (s.transactions || []).find((t: any) => t.id === d.txId); const left = reviewDaysLeft(d.submittedAt); return (
          <Row key={d.id} first={i === 0} title={d.name} sub={tx?.name} chevron right={<Text style={{ fontSize: 13, color: left <= 2 ? C.bad : C.muted, fontWeight: left <= 2 ? '600' : '400' }}>{left < 0 ? 'Overdue' : left + ' business days'}</Text>} onPress={() => router.push({ pathname: '/doc', params: { txId: d.txId, docId: d.id } })} />); })}</Card>
      </>}

      <SectionTitle tone={waiting.length ? 'bad' : undefined}>Speed to lead</SectionTitle>
      {waiting.length ? <Card>{waiting.map((c: any, i: number) => (
        <Row key={c.id} first={i === 0} left={<Avatar c={c} size={34} />} title={fullName(c)} sub={`${c.source} · ${userName(s, c.agentId)}`} right={<Text style={{ color: C.bad, fontWeight: '600', fontSize: 13 }}>{minsSince(c.created)}</Text>} onPress={() => router.push(`/person/${c.id}`)} />
      ))}</Card> : <Card><Empty small>Every new lead has been contacted.</Empty></Card>}

      <SectionTitle>Unread messages</SectionTitle>
      {unread.length ? <Card>{unread.map((c: any, i: number) => { const m = s.activities.find((a: any) => a.contactId === c.id && a.dir === 'in'); return (
        <Row key={c.id} first={i === 0} left={<Avatar c={c} size={34} />} title={fullName(c)} sub={m?.body} right={m ? stamp(m.at) : ''} onPress={() => router.push(`/chat/${c.id}`)} />); })}</Card> : <Card><Empty small>You’re caught up.</Empty></Card>}

      <SectionTitle>Upcoming closings</SectionTitle>
      {pending.length ? <Card>{pending.map((d: any, i: number) => { const c = s.contacts.find((x: any) => x.id === d.contactId); return (
        <Row key={d.id} first={i === 0} title={d.name} sub={`${c ? fullName(c) + ' · ' : ''}${money(d.price)}`} right={d.closeDate ? 'Closes ' + shortDate(d.closeDate) : 'No close date'} chevron onPress={() => (d.txId ? router.push(`/tx/${d.txId}`) : router.push({ pathname: '/deal', params: { id: d.id } }))} />); })}</Card> : <Card><Empty small>Nothing pending.</Empty></Card>}
    </ScrollView>
  );
}
