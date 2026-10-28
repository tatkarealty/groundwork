import { useApp, openTasks, userName, dueTone } from './ctx.js';
import { Icon, Avatar, StagePill, Side, Menu } from './ui.jsx';
import { STAGES, PIPELINES, CALL_OUTCOMES, fullName, phoneFmt, primaryPhone, primaryEmail, ago, due, shortDate, stamp, time, money, moneyFull, priceRange, fill, dayDiff } from './lib.js';
import { act } from './store.js';

const { useState, useEffect } = React;

const TL = {
  call: ['phone', 'Call'], text: ['text', 'Text'], email: ['mail', 'Email'], note: ['note', 'Note'], appt: ['appt', 'Appointment'],
  stage: ['stage', 'Stage'], lead: ['lead', 'Lead'], plan: ['plan', 'Action Plan'], deal: ['deal', 'Deal'],
};
const FILTERS = [['all', 'All'], ['call', 'Calls'], ['text', 'Texts'], ['email', 'Emails'], ['note', 'Notes'], ['appt', 'Appts'], ['sys', 'Updates']];

export function Person({ c }) {
  const { s, dispatch, open, toast } = useApp();
  useEffect(() => { if (c.unread) dispatch({ type: 'contact/read', id: c.id }); }, [c.id]);
  const agent = s.users.find((u) => u.id === c.agentId);
  const digits = primaryPhone(c).replace(/\D/g, '');
  const copy = (v) => { try { navigator.clipboard.writeText(v).then(() => toast('Copied'), () => {}); } catch (e) {} };
  const update = (patch, msg) => { dispatch({ type: 'contact/update', id: c.id, patch }); if (msg) toast(msg); };

  return (
    <div className="person3">
      {/* Left: who they are */}
      <div className="col">
        <div className="panel">
          <div className="p-head">
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <Avatar c={c} lg />
              <div className="grow">
                <div className="p-name">{fullName(c)}</div>
                <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>{c.sides.map((x) => <span key={x} className="pill"><Side side={x} />{x === 'res' ? 'Residential' : 'Commercial'}</span>)}</div>
              </div>
              <button className="btn sm" onClick={() => open({ kind: 'person', contact: c })}>Edit</button>
            </div>
            <div className="two">
              <label className="field"><span>Stage</span><select id="pp-stage" className="input" value={c.stage} onChange={(e) => update({ stage: e.target.value }, 'Stage updated')}>{STAGES.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label className="field"><span>Assigned to</span><select id="pp-agent" className="input" value={c.agentId} onChange={(e) => update({ agentId: e.target.value }, 'Reassigned')}>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
            </div>
            <div className="actions">
              <a className="btn" href={'tel:' + digits}><Icon name="phone" />Call</a>
              <a className="btn" href={'sms:' + digits}><Icon name="text" />Text</a>
              <a className="btn" href={'mailto:' + primaryEmail(c)}><Icon name="mail" />Email</a>
            </div>
          </div>
          <dl className="kv">
            {c.phones.map((p, i) => <React.Fragment key={'p' + i}><dt>{p.label || 'Phone'}</dt><dd className="row" style={{ gap: 4 }}><span className="num">{phoneFmt(p.v)}</span><button className="icon-btn xs" onClick={() => copy(phoneFmt(p.v))} aria-label="Copy phone"><Icon name="copy" size={12} /></button></dd></React.Fragment>)}
            {c.emails.map((m, i) => <React.Fragment key={'e' + i}><dt>{m.label || 'Email'}</dt><dd className="row" style={{ gap: 4 }}><span className="ellipsis">{m.v}</span><button className="icon-btn xs" onClick={() => copy(m.v)} aria-label="Copy email"><Icon name="copy" size={12} /></button></dd></React.Fragment>)}
            {!c.phones.length && !c.emails.length && <><dt>Contact</dt><dd className="dim">No phone or email</dd></>}
            {c.address && <><dt>Address</dt><dd>{c.address}</dd></>}
            <dt>Source</dt><dd>{c.source}</dd>
            <dt>Created</dt><dd>{shortDate(c.created)} · {ago(c.created)}</dd>
            <dt>Last comm.</dt><dd>{c.lastComm ? ago(c.lastComm) : <span style={{ color: 'var(--bad)' }}>Never contacted</span>}</dd>
            <dt>Price</dt><dd className="num">{priceRange(c) || '—'}</dd>
            <dt>Timeframe</dt><dd>{c.timeframe || '—'}</dd>
            <dt>Lender</dt><dd>{c.lender || '—'}</dd>
          </dl>
          <Tags c={c} />
          <Background c={c} />
        </div>
      </div>

      {/* Middle: log + timeline */}
      <Timeline c={c} agent={agent} />

      {/* Right: what's next */}
      <div className="col">
        <TasksBox c={c} />
        <ApptBox c={c} />
        <DealsBox c={c} />
        <PlansBox c={c} />
      </div>
    </div>
  );
}

function Tags({ c }) {
  const { s, dispatch } = useApp();
  const [v, setV] = useState('');
  const all = [...new Set(s.contacts.flatMap((x) => x.tags))].filter((t) => !c.tags.includes(t));
  const add = () => { const t = v.trim(); if (t && !c.tags.includes(t)) dispatch({ type: 'contact/update', id: c.id, patch: { tags: [...c.tags, t] } }); setV(''); };
  return (
    <div className="box">
      <div className="label">Tags</div>
      <div className="chips">
        {c.tags.map((t) => <span className="tag" key={t}>{t}<button aria-label={'Remove ' + t} onClick={() => dispatch({ type: 'contact/update', id: c.id, patch: { tags: c.tags.filter((x) => x !== t) } })}><Icon name="x" size={10} /></button></span>)}
        <input id="tag-add" className="tag-input" placeholder="+ Add tag" list="tag-opts" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} onBlur={add} />
        <datalist id="tag-opts">{all.map((t) => <option key={t} value={t} />)}</datalist>
      </div>
    </div>
  );
}

function Background({ c }) {
  const { dispatch, toast } = useApp();
  const [v, setV] = useState(c.background || '');
  const dirty = v !== (c.background || '');
  return (
    <div className="box">
      <div className="label">Background</div>
      <textarea id="bg" className="input" style={{ minHeight: 64 }} value={v} placeholder="Motivation, family, timing, what matters to them…" onChange={(e) => setV(e.target.value)} />
      {dirty && <div><button className="btn sm primary" onClick={() => { dispatch({ type: 'contact/update', id: c.id, patch: { background: v } }); toast('Saved'); }}>Save</button></div>}
    </div>
  );
}

function Timeline({ c, agent }) {
  const { s, dispatch, open, toast } = useApp();
  const [mode, setMode] = useState('note');
  const [body, setBody] = useState('');
  const [subject, setSubject] = useState('');
  const [outcome, setOutcome] = useState('Talked');
  const [inbound, setInbound] = useState(false);
  const [filter, setFilter] = useState('all');
  const templates = s.templates.filter((t) => t.kind.toLowerCase() === mode);
  const acts = s.activities.filter((a) => a.contactId === c.id && (filter === 'all' || (filter === 'sys' ? ['stage', 'lead', 'plan', 'deal'].includes(a.type) : a.type === filter))).sort((a, b) => b.at.localeCompare(a.at));
  const ok = mode === 'call' || body.trim();
  const log = () => {
    if (!ok) return;
    const x = mode === 'call' ? { outcome, dir: 'out' } : mode === 'note' ? {} : { dir: inbound ? 'in' : 'out', subject: mode === 'email' ? subject : undefined };
    dispatch({ type: 'activity/add', activity: act(c.id, mode, body.trim() || outcome, x) });
    if (inbound) dispatch({ type: 'contact/read', id: c.id });
    toast((mode === 'call' ? 'Call' : TL[mode][1]) + ' logged');
    setBody(''); setSubject(''); setInbound(false);
  };
  const useTemplate = (t) => { setBody(fill(t.body, c, agent)); if (t.subject) setSubject(t.subject); };
  return (
    <div className="panel">
      <div className="composer">
        <div className="tabs" role="tablist">
          {[['note', 'Note'], ['call', 'Log Call'], ['text', 'Text'], ['email', 'Email']].map(([k, l]) => <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}><Icon name={TL[k][0]} size={14} />{l}</button>)}
          <button role="tab" onClick={() => open({ kind: 'appt', contactId: c.id })}><Icon name="appt" size={14} />Appointment</button>
          <button role="tab" onClick={() => open({ kind: 'task', contactId: c.id })}><Icon name="tasks" size={14} />Task</button>
        </div>
        {mode === 'call' && <div className="chips">{CALL_OUTCOMES.map((o) => <button key={o} className={'chip' + (outcome === o ? ' on' : '')} onClick={() => setOutcome(o)}>{o}</button>)}</div>}
        {(mode === 'text' || mode === 'email') && templates.length > 0 && (
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><Menu label="Templates" icon="note" items={templates.map((t) => ({ label: t.name, onClick: () => useTemplate(t) }))} /><label className="row dim" style={{ gap: 6, fontSize: 13 }}><input type="checkbox" checked={inbound} onChange={(e) => setInbound(e.target.checked)} />They sent this (inbound)</label></div>
        )}
        {mode === 'email' && <input id="em-subject" className="input" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />}
        <textarea id="composer-body" className="input" value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) log(); }}
          placeholder={{ note: 'Add a note…', call: 'What did you talk about?', text: `Text to ${c.first}…`, email: `Email to ${c.first}…` }[mode]} />
        <div className="row">
          <span className="dim grow" style={{ fontSize: 12 }}>{mode === 'text' || mode === 'email' ? 'Logs the message here. Sending from Groundwork turns on when texting and email are connected.' : '⌘/Ctrl + Enter to save'}</span>
          <button className="btn primary" disabled={!ok} onClick={log}>{mode === 'note' ? 'Add Note' : mode === 'call' ? 'Log Call' : inbound ? 'Log received ' + mode : 'Log ' + mode}</button>
        </div>
      </div>
      <div className="tl-filters chips">{FILTERS.map(([k, l]) => <button key={k} className={'chip' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{l}</button>)}</div>
      <div className="timeline">
        {acts.map((a) => (
          <div className={'tl' + (a.dir === 'in' ? ' inbound' : '')} key={a.id}>
            <span className={'tl-ic ' + a.type}><Icon name={(TL[a.type] || TL.note)[0]} size={14} /></span>
            <div style={{ minWidth: 0 }}>
              <div className="tl-meta">
                <b>{(TL[a.type] || TL.note)[1]}</b>
                {a.dir === 'in' && <span className="pill blue xs">Received</span>}
                {a.outcome && <span className={'pill xs ' + (a.outcome === 'Talked' ? 'good' : a.outcome === 'Bad Number' ? 'bad' : '')}>{a.outcome}</span>}
                <span>{stamp(a.at)}</span>
                {a.by && <span>· {userName(s, a.by)}</span>}
              </div>
              {a.subject && <div className="tl-subj">{a.subject}</div>}
              <div className="tl-body">{a.body}</div>
            </div>
          </div>
        ))}
        {!acts.length && <div className="empty">Nothing here yet.</div>}
      </div>
    </div>
  );
}

function TasksBox({ c }) {
  const { s, dispatch, open } = useApp();
  const ts = openTasks(s, c.id);
  return (
    <div className="panel">
      <div className="panel-h"><h2>Tasks</h2><span className="sub">{ts.length}</span><div className="end"><button className="icon-btn" onClick={() => open({ kind: 'task', contactId: c.id })} aria-label="Add task"><Icon name="plus" /></button></div></div>
      {ts.length ? <div className="list">{ts.map((t) => (
        <div className="li tight" key={t.id}>
          <button className="task-check" onClick={() => dispatch({ type: 'task/toggle', id: t.id })} aria-label="Mark done"><Icon name="check" size={12} stroke={3} /></button>
          <div className="grow" style={{ cursor: 'pointer' }} onClick={() => open({ kind: 'task', task: t })}><div className="ellipsis">{t.title}</div><div className={'when' + dueTone(t.due)}>{t.type} · {due(t.due)}{t.runId && ' · plan'}</div></div>
        </div>
      ))}</div> : <div className="empty warn-text">No next task. Add one so they don't slip.</div>}
    </div>
  );
}

function ApptBox({ c }) {
  const { s, open } = useApp();
  const ap = s.appts.filter((a) => a.contactId === c.id).sort((a, b) => a.start.localeCompare(b.start));
  const upcoming = ap.filter((a) => dayDiff(a.start) >= 0);
  return (
    <div className="panel">
      <div className="panel-h"><h2>Appointments</h2><div className="end"><button className="icon-btn" onClick={() => open({ kind: 'appt', contactId: c.id })} aria-label="Add appointment"><Icon name="plus" /></button></div></div>
      {upcoming.length ? <div className="list">{upcoming.map((a) => (
        <div className="li tight click" key={a.id} onClick={() => open({ kind: 'appt', appt: a })}>
          <div className="date-tile"><b>{new Date(a.start).getDate()}</b><span>{new Date(a.start).toLocaleDateString('en-US', { month: 'short' })}</span></div>
          <div className="grow"><div className="ellipsis">{a.title}</div><div className="dim" style={{ fontSize: 12 }}>{time(a.start)} · {a.location || a.type}</div></div>
        </div>
      ))}</div> : <div className="empty">No upcoming appointments.</div>}
    </div>
  );
}

function DealsBox({ c }) {
  const { s, open } = useApp();
  const ds = s.deals.filter((d) => d.contactId === c.id);
  return (
    <div className="panel">
      <div className="panel-h"><h2>Deals</h2><div className="end"><button className="icon-btn" onClick={() => open({ kind: 'deal', contactId: c.id })} aria-label="Add deal"><Icon name="plus" /></button></div></div>
      {ds.map((d) => {
        const st = PIPELINES[d.pipeline].stages;
        return (
          <div key={d.id} className="deal-box" onClick={() => open({ kind: 'deal', deal: d })}>
            <div className="row"><b className="grow ellipsis">{d.name}</b><span className="pill">{PIPELINES[d.pipeline].name}</span></div>
            <div className="stage-track">{st.map((x, i) => <i key={x} className={i <= st.indexOf(d.stage) ? 'on' : ''} />)}</div>
            <div className="row muted" style={{ fontSize: 12.5 }}><span>{d.stage}</span><span className="grow" /><span className="num">{moneyFull(d.price)}</span></div>
          </div>
        );
      })}
      {!ds.length && <div className="empty">No deals.</div>}
      {c.sides.includes('com') && <div className="deal-box" style={{ cursor: 'default' }}><div className="row muted" style={{ fontSize: 12.5 }}><Side side="com" />Commercial deals will appear here.</div></div>}
    </div>
  );
}

function PlansBox({ c }) {
  const { s, dispatch, toast } = useApp();
  const runs = (c.runs || []).filter((r) => r.status !== 'stopped');
  return (
    <div className="panel">
      <div className="panel-h"><h2>Action Plans</h2><div className="end"><Menu label="Apply" className="btn sm" items={s.plans.map((p) => ({ label: p.name, onClick: () => { dispatch({ type: 'plan/apply', contactId: c.id, planId: p.id }); toast('Action plan started'); } }))} /></div></div>
      {runs.length ? <div className="list">{runs.map((r) => {
        const p = s.plans.find((x) => x.id === r.planId);
        const left = s.tasks.filter((t) => t.runId === r.id && !t.done).length;
        return (
          <div className="li tight" key={r.id}>
            <Icon name={r.status === 'paused' ? 'pause' : 'play'} size={14} />
            <div className="grow"><div className="ellipsis">{p ? p.name : 'Deleted plan'}</div><div className="dim" style={{ fontSize: 12 }}>{r.status === 'paused' ? 'Paused — they replied' : `${left} step${left === 1 ? '' : 's'} left`} · started {ago(r.started).toLowerCase()}</div></div>
            <button className="btn sm ghost" onClick={() => { dispatch({ type: 'plan/stop', contactId: c.id, runId: r.id }); toast('Action plan stopped'); }}>Stop</button>
          </div>
        );
      })}</div> : <div className="empty">No action plan running.</div>}
    </div>
  );
}
