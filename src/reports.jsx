import { useApp, allDeals } from './ctx.js';
import { SOURCES, money, daysSince, dayDiff } from './lib.js';

const { useState } = React;
const RANGES = [['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['ytd', 'Year to date']];

export function Reporting() {
  const { s } = useApp();
  const [range, setRange] = useState('30');
  const days = range === 'ytd' ? Math.ceil((Date.now() - new Date(new Date().getFullYear(), 0, 1)) / 864e5) : Number(range);
  const inRange = (iso) => iso && daysSince(iso) < days;
  const acts = s.activities.filter((a) => inRange(a.at));

  const agents = s.users.map((u) => {
    const mine = acts.filter((a) => a.by === u.id);
    return {
      u,
      calls: mine.filter((a) => a.type === 'call').length,
      convos: mine.filter((a) => a.type === 'call' && a.outcome === 'Talked').length,
      texts: mine.filter((a) => a.type === 'text' && a.dir === 'out').length,
      emails: mine.filter((a) => a.type === 'email' && a.dir === 'out').length,
      notes: mine.filter((a) => a.type === 'note').length,
      appts: s.appts.filter((p) => p.agentId === u.id && inRange(p.start)).length,
      done: s.tasks.filter((t) => t.agentId === u.id && t.done && inRange(t.doneAt)).length,
      leads: s.contacts.filter((c) => c.agentId === u.id && inRange(c.created)).length,
    };
  });

  const leads = s.contacts.filter((c) => inRange(c.created));
  const firstTouch = (c) => s.activities.filter((a) => a.contactId === c.id && a.by && ['call', 'text', 'email'].includes(a.type) && a.dir !== 'in').map((a) => a.at).sort()[0];
  const sources = [...new Set([...SOURCES, ...s.contacts.map((c) => c.source)])].map((src) => {
    const ls = leads.filter((c) => c.source === src);
    const all = s.contacts.filter((c) => c.source === src);
    const closed = allDeals(s, { commercial: true }).filter((d) => d.stage === 'Closed' && all.some((c) => c.id === d.contactId));
    return {
      src, n: ls.length,
      contacted: ls.filter((c) => c.lastComm).length,
      appts: ls.filter((c) => s.appts.some((p) => p.contactId === c.id)).length,
      active: all.filter((c) => ['Appointment Set', 'Met with Customer', 'Showing Homes', 'Submitting Offers', 'Listing Agreement', 'Active Listing', 'Under Contract', 'Closed'].includes(c.stage)).length,
      closed: closed.length, vol: closed.reduce((t, d) => t + (d.price || 0), 0),
    };
  }).filter((r) => r.n || r.closed || r.active);
  const maxN = Math.max(1, ...sources.map((r) => r.n));

  const speeds = leads.map((c) => { const f = firstTouch(c); return f ? (new Date(f) - new Date(c.created)) / 6e4 : null; }).filter((x) => x != null && x >= 0).sort((a, b) => a - b);
  const median = speeds.length ? speeds[Math.floor(speeds.length / 2)] : null;
  const fmtMin = (m) => (m == null ? '—' : m < 60 ? Math.round(m) + ' min' : m < 1440 ? (m / 60).toFixed(1) + ' hr' : (m / 1440).toFixed(1) + ' days');

  const deals = allDeals(s, { commercial: true });
  const closed = deals.filter((d) => d.stage === 'Closed' && inRange(d.closeDate));
  const pending = deals.filter((d) => d.stage === 'Pending');
  const gci = (ds) => ds.reduce((t, d) => t + (d.price || 0) * (d.commissionPct || 0) / 100, 0);

  return (
    <>
      <div className="toolbar"><div className="chips">{RANGES.map(([k, l]) => <button key={k} className={'chip' + (range === k ? ' on' : '')} onClick={() => setRange(k)}>{l}</button>)}</div></div>
      <div className="kpis">
        <div className="panel kpi"><div className="label">New leads</div><div className="v">{leads.length}</div><div className="s"><b>{leads.filter((c) => c.lastComm).length}</b> contacted</div></div>
        <div className="panel kpi"><div className="label">Median speed to lead</div><div className="v">{fmtMin(median)}</div><div className="s">Time to first call, text or email</div></div>
        <div className="panel kpi"><div className="label">Closed</div><div className="v">{money(closed.reduce((t, d) => t + (d.price || 0), 0))}</div><div className="s"><b>{money(gci(closed))}</b> GCI · {closed.length} deals</div></div>
        <div className="panel kpi"><div className="label">Pending now</div><div className="v">{money(pending.reduce((t, d) => t + (d.price || 0), 0))}</div><div className="s"><b>{money(gci(pending))}</b> GCI · {pending.length} deals</div></div>
      </div>
      <div className="panel">
        <div className="panel-h"><h2>Agent activity</h2></div>
        <div className="table-wrap"><table className="grid static">
          <thead><tr><th>Agent</th><th className="r">New leads</th><th className="r">Calls</th><th className="r">Conversations</th><th className="r">Texts</th><th className="r">Emails</th><th className="r">Notes</th><th className="r">Appts</th><th className="r">Tasks done</th></tr></thead>
          <tbody>{agents.map((r) => <tr key={r.u.id}><td>{r.u.name}</td>{['leads', 'calls', 'convos', 'texts', 'emails', 'notes', 'appts', 'done'].map((k) => <td key={k} className="r num">{r[k]}</td>)}</tr>)}</tbody>
        </table></div>
      </div>
      <div className="panel">
        <div className="panel-h"><h2>Lead sources</h2><span className="sub">Leads in range · conversion is all-time for that source</span></div>
        <div className="table-wrap"><table className="grid static">
          <thead><tr><th>Source</th><th style={{ width: '28%' }}>Leads</th><th className="r">Contacted</th><th className="r">Got appt</th><th className="r">Became clients</th><th className="r">Closed</th><th className="r">Closed volume</th></tr></thead>
          <tbody>{sources.map((r) => (
            <tr key={r.src}><td>{r.src}</td><td><div className="row" style={{ gap: 8 }}><div className="bar grow"><i style={{ width: (r.n / maxN) * 100 + '%' }} /></div><span className="num" style={{ width: 24, textAlign: 'right' }}>{r.n}</span></div></td>
              <td className="r num">{r.n ? Math.round((r.contacted / r.n) * 100) + '%' : '—'}</td><td className="r num">{r.appts}</td><td className="r num">{r.active}</td><td className="r num">{r.closed}</td><td className="r num">{money(r.vol)}</td></tr>
          ))}</tbody>
        </table></div>
      </div>
    </>
  );
}
