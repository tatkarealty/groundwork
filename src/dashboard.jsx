import { useApp, go, contactOf, userName, canReview, reviewQueue, allDeals } from './ctx.js';
import { Icon, Avatar, StagePill } from './ui.jsx';
import { TaskRow } from './tasks.jsx';
import { reviewDaysLeft } from './txdata.js';
import { fullName, money, shortDate, time, dayDiff, daysSince, sameDay, ago, stamp } from './lib.js';

export function Dashboard() {
  const { s, open } = useApp();
  const me = s.users.find((u) => u.id === s.me);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const week = (iso) => daysSince(iso) <= 6;
  const mine = (x) => x.agentId === s.me;
  const newLeads = s.contacts.filter((c) => week(c.created) && c.stage !== 'Trash');
  const waiting = s.contacts.filter((c) => c.stage === 'Lead' && !c.lastComm).sort((a, b) => a.created.localeCompare(b.created));
  const calls = s.activities.filter((a) => a.type === 'call' && week(a.at) && a.by === s.me);
  const talked = calls.filter((a) => a.outcome === 'Talked').length;
  const appts = s.appts.filter((a) => mine(a) && dayDiff(a.start) >= 0 && dayDiff(a.start) <= 6);
  const todayAppts = s.appts.filter((a) => mine(a) && sameDay(a.start, Date.now())).sort((a, b) => a.start.localeCompare(b.start));
  const pending = allDeals(s, { commercial: true }).filter((d) => d.stage === 'Pending');
  const dueNow = s.tasks.filter((t) => !t.done && mine(t) && dayDiff(t.due) <= 0).sort((a, b) => a.due.localeCompare(b.due));
  const unread = s.contacts.filter((c) => c.unread);
  const callIds = [...new Set(dueNow.filter((t) => t.type === 'Call' && t.contactId).map((t) => t.contactId))];
  const minsSince = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 6e4); return m < 60 ? m + ' min' : m < 1440 ? Math.round(m / 60) + ' hr' : Math.round(m / 1440) + ' days'; };

  return (
    <>
      <div className="hello">
        <div><h1>{greet}, {me?.name.split(' ')[0]}</h1><div className="muted">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</div></div>
        <div className="row" style={{ gap: 8 }}>
          {callIds.length > 0 && <button className="btn" onClick={() => open({ kind: 'call', ids: callIds })}><Icon name="phone" />Start calls due ({callIds.length})</button>}
        </div>
      </div>
      <div className="kpis">
        <div className="panel kpi"><div className="label">New leads · 7 days</div><div className="v">{newLeads.length}</div><div className="s">{waiting.length ? <><b className="bad">{waiting.length}</b> waiting on first contact</> : 'All contacted'}</div></div>
        <div className="panel kpi"><div className="label">My calls · 7 days</div><div className="v">{calls.length}</div><div className="s"><b>{talked}</b> conversations</div></div>
        <div className="panel kpi"><div className="label">Appointments · next 7 days</div><div className="v">{appts.length}</div><div className="s">{todayAppts.length ? <><b>{todayAppts.length}</b> today</> : 'None today'}</div></div>
        <div className="panel kpi"><div className="label">Pending</div><div className="v">{money(pending.reduce((t, d) => t + (d.price || 0), 0))}</div><div className="s"><b>{money(pending.reduce((t, d) => t + (d.price || 0) * (d.commissionPct || 0) / 100, 0))}</b> GCI · {pending.length} deals</div></div>
      </div>
      <div className="dash">
        <div className="col">
          <div className="panel">
            <div className="panel-h"><h2>My tasks due</h2><span className="sub">{dueNow.length ? dueNow.length + ' to do' : 'All clear'}</span><div className="end"><a className="btn sm ghost" href="#tasks">All tasks</a></div></div>
            {dueNow.length ? <div className="list">{dueNow.map((t) => <TaskRow key={t.id} t={t} />)}</div> : <div className="empty">Nothing due.</div>}
          </div>
          <div className="panel">
            <div className="panel-h"><h2>Today's appointments</h2><div className="end"><a className="btn sm ghost" href="#calendar">Calendar</a></div></div>
            {todayAppts.length ? <div className="list">{todayAppts.map((a) => { const c = contactOf(s, a.contactId); return (
              <div className="li click" key={a.id} onClick={() => open({ kind: 'appt', appt: a })}><span className="when" style={{ width: 64 }}>{time(a.start)}</span><div className="grow"><div className="ellipsis">{a.title}</div><div className="dim" style={{ fontSize: 12.5 }}>{c ? fullName(c) : ''}{a.location ? ' · ' + a.location : ''}</div></div><span className="pill xs">{a.type}</span></div>); })}</div> : <div className="empty">No appointments today.</div>}
          </div>
        </div>
        <div className="col">
          <ReviewPanel />
          <div className="panel">
            <div className="panel-h"><h2>Speed to lead</h2><span className="sub">New leads not contacted</span></div>
            {waiting.length ? <div className="list">{waiting.map((c) => (
              <div className="li click" key={c.id} onClick={() => go('person-' + c.id)}><Avatar c={c} sm /><div className="grow"><div className="ellipsis">{fullName(c)}</div><div className="dim" style={{ fontSize: 12.5 }}>{c.source} · {userName(s, c.agentId)}</div></div><span className="when late">{minsSince(c.created)}</span></div>
            ))}</div> : <div className="empty">Every new lead has been contacted.</div>}
          </div>
          <div className="panel">
            <div className="panel-h"><h2>Unread messages</h2><div className="end"><a className="btn sm ghost" href="#inbox">Inbox</a></div></div>
            {unread.length ? <div className="list">{unread.map((c) => { const m = s.activities.find((a) => a.contactId === c.id && a.dir === 'in'); return (
              <div className="li click" key={c.id} onClick={() => go('inbox-' + c.id)}><Avatar c={c} sm /><div className="grow"><div className="ellipsis" style={{ fontWeight: 600 }}>{fullName(c)}</div><div className="dim ellipsis" style={{ fontSize: 12.5 }}>{m?.body}</div></div><span className="when">{m ? stamp(m.at) : ''}</span></div>); })}</div> : <div className="empty">You're caught up.</div>}
          </div>
          <div className="panel">
            <div className="panel-h"><h2>Upcoming closings</h2></div>
            {pending.length ? <div className="list">{pending.sort((a, b) => (a.closeDate || 'z').localeCompare(b.closeDate || 'z')).map((d) => { const c = contactOf(s, d.contactId); return (
              <div className="li click" key={d.id} onClick={() => (d.txId ? go('tx-' + d.txId) : open({ kind: 'deal', deal: d }))}><div className="grow"><div className="ellipsis">{d.name}</div><div className="dim" style={{ fontSize: 12.5 }}>{c ? fullName(c) : ''} · {money(d.price)}</div></div><span className="when">{d.closeDate ? 'Closes ' + shortDate(d.closeDate) : 'No close date'}</span></div>); })}</div> : <div className="empty">Nothing pending.</div>}
          </div>
        </div>
      </div>
    </>
  );
}

function ReviewPanel() {
  const { s, account, sync } = useApp();
  if (!canReview(account)) return null;
  const docs = reviewQueue(s, account, sync?.meta?.external).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  if (!docs.length) return null;
  return (
    <div className="panel">
      <div className="panel-h"><h2>Documents to review</h2><span className="sub">{docs.length} waiting</span><div className="end"><a className="btn sm ghost" href="#transactions-review">Review queue</a></div></div>
      <div className="list">{docs.slice(0, 6).map((d) => { const tx = (s.transactions || []).find((t) => t.id === d.txId); const left = reviewDaysLeft(d.submittedAt); return (
        <div className="li click" key={d.id} onClick={() => go('tx-' + d.txId)}><div className="grow" style={{ minWidth: 0 }}><div className="ellipsis">{d.name}</div><div className="dim ellipsis" style={{ fontSize: 12.5 }}>{tx?.name}</div></div><span className={'when' + (left <= 2 ? ' late' : '')}>{left < 0 ? 'Overdue' : left + ' business days'}</span></div>); })}</div>
    </div>
  );
}
