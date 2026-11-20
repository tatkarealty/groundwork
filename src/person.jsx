import { useApp, go, TAGS, openTasks, userName, dueTone, lastActivity, relInfo, allDeals } from './ctx.js';
import { Icon, Side, Menu, ConfirmButtons, ConfirmSelect } from './ui.jsx';
import { STAGES, STAGE_TONE, PIPELINES, CALL_OUTCOMES, fullName, phoneFmt, primaryPhone, primaryEmail, ago, due, stamp, time, moneyFull, fill, dayDiff } from './lib.js';
import { act } from './store.js';
import { GROUPS, addressField, InlineField, FieldRows, filledCount } from './details.jsx';
import { txProgress } from './tx.jsx';
import { useComm, sendComm, TEXT_STATUS, optedOut, isEscrowEmail } from './comm.js';
import { TX_TYPES } from './txdata.js';
import { Attachments } from './email.jsx';

const { useState, useEffect } = React;

const TL = {
  call: ['phone', 'Call'], text: ['text', 'Text'], email: ['mail', 'Email'], note: ['note', 'Note'], appt: ['appt', 'Appointment'],
  stage: ['stage', 'Stage'], lead: ['lead', 'Lead'], plan: ['plan', 'Action Plan'], deal: ['deal', 'Deal'],
};
const SYS = ['stage', 'lead', 'plan', 'deal'];
const AVATAR_COLORS = ['#e8774a', '#4eaddd', '#8b7cf6', '#3fb97a', '#e3a33b', '#ec5f56', '#2fb3a6', '#c56cd6'];
const colorFor = (c) => AVATAR_COLORS[[...(c.id || '')].reduce((t, ch) => t + ch.charCodeAt(0), 0) % AVATAR_COLORS.length];
const initials = (c) => ((c.first || '?')[0] + ((c.last || '')[0] || '')).toUpperCase();

// The order of the People list you came from, so ← and → move through it.
export const listOrder = { ids: [] };

/* A collapsible profile section: icon, title, optional + button. */
function Section({ id, icon, title, count, onAdd, addLabel, children, defaultOpen = true, actions }) {
  const key = 'gw:sec:' + id;
  const [open, setOpen] = useState(() => { try { const v = localStorage.getItem(key); return v == null ? defaultOpen : v === '1'; } catch (e) { return defaultOpen; } });
  const toggle = () => { setOpen(!open); try { localStorage.setItem(key, open ? '0' : '1'); } catch (e) {} };
  return (
    <section className="psec">
      <div className="psec-h">
        <button className="psec-t" onClick={toggle} aria-expanded={open}><Icon name={icon} size={15} /><span>{title}</span>{count != null && <span className="psec-n">{count}</span>}</button>
        <span className="grow" />
        {actions}
        {onAdd && <button className="add-link" onClick={onAdd} aria-label={addLabel || 'Add'} title={addLabel}><Icon name="plus" size={13} />Add</button>}
        <button className="psec-chev" onClick={toggle} aria-label={open ? 'Collapse ' + title : 'Expand ' + title}><Icon name={open ? 'up' : 'down'} size={14} /></button>
      </div>
      {open && <div className="psec-b">{children}</div>}
    </section>
  );
}

export function Person({ c }) {
  const { s, dispatch, open, toast, account } = useApp();
  const [mode, setMode] = useState('note');
  const [focusTick, setFocusTick] = useState(0);
  useEffect(() => { if (c.unread) dispatch({ type: 'contact/read', id: c.id }); }, [c.id]);
  // ← / → to the previous / next person in the list, unless typing.
  useEffect(() => {
    const k = (e) => {
      if (e.target.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
      const i = listOrder.ids.indexOf(c.id);
      if (i < 0) return;
      if (e.key === 'ArrowRight' && listOrder.ids[i + 1]) go('person-' + listOrder.ids[i + 1]);
      if (e.key === 'ArrowLeft' && i > 0) go('person-' + listOrder.ids[i - 1]);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [c.id]);
  const agent = s.users.find((u) => u.id === c.agentId);
  const startMode = (m) => { setMode(m); setFocusTick((n) => n + 1); };
  return (
    <div className="lead">
      <LeadHeader c={c} agent={agent} onAction={startMode} />
      <div className="lead-body">
        <div className="lead-main">
          <Composer c={c} agent={agent} mode={mode} setMode={setMode} focusTick={focusTick} />
          <History c={c} />
        </div>
        <SidePanel c={c} />
      </div>
    </div>
  );
}

/* ---------- header: who they are, where they stand, and what to do ---------- */
function LeadHeader({ c, agent, onAction }) {
  const { s, dispatch, open, toast, account } = useApp();
  const role = account?.role;
  // Owners reassign to anyone; team leads within their team; agents can't reassign.
  const canAssign = !account || role === 'owner' || role === 'lead';
  const assignable = role === 'lead' ? s.users.filter((u) => u.team === account.team || u.id === c.agentId) : s.users;
  const update = (patch, msg) => { dispatch({ type: 'contact/update', id: c.id, patch }); if (msg) toast(msg); };
  const copy = (v) => { try { navigator.clipboard.writeText(v).then(() => toast('Copied'), () => {}); } catch (e) {} };
  const pos = listOrder.ids.indexOf(c.id);
  const [confirmDel, setConfirmDel] = useState(false);
  const phone = (c.phones || [])[0], email = (c.emails || [])[0];
  return (
    <header className="lh panel">
      <div className="lh-top">
        <span className="lh-av" style={{ background: colorFor(c) }}>{initials(c)}</span>
        <div className="lh-id">
          <div className="row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="p-name lh-name" onClick={() => open({ kind: 'person', contact: c })} title="Edit name">{fullName(c)}</button>
            <span className={'lh-stage tone-' + (STAGE_TONE[c.stage] || 'none')}>
              <ConfirmSelect id="pp-stage" value={c.stage} onSave={(v) => update({ stage: v }, 'Stage updated')}>{STAGES.map((x) => <option key={x}>{x}</option>)}</ConfirmSelect>
              <Icon name="down" size={12} />
            </span>
            {c.sides.map((x) => <span key={x} className="lh-side" title={x === 'res' ? 'Residential' : 'Commercial'}><Side side={x} /></span>)}
          </div>
          <div className="lh-meta">
            <span className={c.lastComm ? '' : 'bad'}>{c.lastComm ? 'Last contacted ' + ago(c.lastComm).toLowerCase() : 'Not contacted yet'}</span>
            <span className="dot-sep" />
            {canAssign
              ? <span className="lh-agent">Agent <ConfirmSelect id="pp-agent" value={c.agentId || ''} onSave={(v) => update({ agentId: v }, 'Reassigned')}>{assignable.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</ConfirmSelect></span>
              : <span>Agent {agent?.name || 'unassigned'}</span>}
            {c.source && <><span className="dot-sep" /><span>From {c.source}</span></>}
          </div>
        </div>
        <div className="lh-nav">
          {pos >= 0 && <>
            <button className="icon-btn" disabled={pos <= 0} onClick={() => go('person-' + listOrder.ids[pos - 1])} aria-label="Previous person" title="Previous (←)"><Icon name="back" size={16} /></button>
            <span className="dim lh-pos">{pos + 1} / {listOrder.ids.length}</span>
            <button className="icon-btn" disabled={pos >= listOrder.ids.length - 1} onClick={() => go('person-' + listOrder.ids[pos + 1])} aria-label="Next person" title="Next (→)"><Icon name="next" size={16} /></button>
          </>}
          <Menu icon="more" className="icon-btn" title="More" items={[
            { label: 'Edit name & contact info', onClick: () => open({ kind: 'person', contact: c }) },
            { label: 'Start a transaction', onClick: () => open({ kind: 'tx', contactId: c.id }) },
            { label: 'Delete person…', onClick: () => setConfirmDel(true) },
          ]} />
        </div>
      </div>
      <div className="lh-bottom">
        <div className="lh-contact">
          {(c.phones || []).map((p, i) => (
            <span className="lh-chip" key={'p' + i}><Icon name="phone" size={13} /><a href={'tel:' + p.v} className="num">{phoneFmt(p.v)}</a>{p.label && <span className="dim">{p.label.toLowerCase()}</span>}<button className="icon-btn xs" onClick={() => copy(phoneFmt(p.v))} aria-label="Copy phone" title="Copy"><Icon name="copy" size={11} /></button></span>
          ))}
          {(c.emails || []).map((m, i) => (
            <span className="lh-chip" key={'e' + i}><Icon name="mail" size={13} /><a href={'mailto:' + m.v} className="ellipsis">{m.v}</a><button className="icon-btn xs" onClick={() => copy(m.v)} aria-label="Copy email" title="Copy"><Icon name="copy" size={11} /></button></span>
          ))}
          <span className="lh-chip addr"><Icon name="home" size={13} /><InlineField c={c} f={addressField} emptyText="Add address" bare /></span>
        </div>
        <div className="lh-actions">
          <button className="qa" onClick={() => onAction('call')} disabled={!phone} title={phone ? 'Log a call' : 'No phone number'}><Icon name="phone" size={15} />Call</button>
          <button className="qa" onClick={() => onAction('text')} id="qa-text"><Icon name="text" size={15} />Text</button>
          <button className="qa" onClick={() => onAction('email')} id="qa-email"><Icon name="mail" size={15} />Email</button>
          <button className="qa" onClick={() => onAction('note')}><Icon name="note" size={15} />Note</button>
          <button className="qa ghost" id="start-tx" onClick={() => open({ kind: 'tx', contactId: c.id })}><Icon name="folder" size={15} />Start transaction</button>
        </div>
      </div>
      {confirmDel && (
        <div className="lh-del"><span className="muted">Delete {fullName(c)} and their tasks, notes and deals?</span><button className="btn sm danger" onClick={() => { dispatch({ type: 'contact/delete', id: c.id }); toast('Person deleted'); go('people'); }}>Delete</button><button className="btn sm ghost" onClick={() => setConfirmDel(false)}>Cancel</button></div>
      )}
    </header>
  );
}

/* ---------- composer: note, email, text or call in one place ---------- */
const MODES = [['note', 'Note', 'note'], ['email', 'Email', 'mail'], ['text', 'Text', 'text'], ['call', 'Call', 'phone']];
function Composer({ c, agent, mode, setMode, focusTick }) {
  const { s, dispatch, toast, account } = useApp();
  const comm = useComm(account);
  const [to, setTo] = useState('');
  const [copyMe, setCopyMe] = useState(false);
  const [files, setFiles] = useState([]);
  const [later, setLater] = useState(null);
  const [picking, setPicking] = useState(false);
  const [sending, setSending] = useState(false);
  const [body, setBody] = useState('');
  const [subject, setSubject] = useState('');
  const [outcome, setOutcome] = useState('Talked');
  const [inbound, setInbound] = useState(false);
  const [calling, setCalling] = useState(false);
  const callNums = (c.phones || []).map((p) => p.v);
  const [callTo, setCallTo] = useState('');
  const callDest = callNums.includes(callTo) ? callTo : callNums[0] || '';
  const canCall = mode === 'call' && comm?.voice && callNums.length > 0;
  const callNow = async () => {
    setCalling(true);
    try {
      const a = await sendComm('call', { contactId: c.id, to: callDest });
      dispatch({ type: 'activity/add', activity: a });
      toast(`Answer your cell — we’ll connect you to ${c.first || 'them'}`);
    } catch (e) { toast(e.message); }
    setTimeout(() => setCalling(false), 4000);
  };
  const ref = React.useRef(null);
  useEffect(() => { if (focusTick) setTimeout(() => (mode === 'email' && !subject ? document.getElementById('em-subject') : ref.current)?.focus(), 30); }, [focusTick]);
  const templates = s.templates.filter((t) => t.kind.toLowerCase() === mode);
  const ok = mode === 'call' || body.trim();
  const addrs = mode === 'email' ? (c.emails || []).map((e) => e.v) : mode === 'text' ? (c.phones || []).map((p) => p.v) : [];
  const canSend = !inbound && (mode === 'email' ? comm?.email : mode === 'text' ? comm?.text : false) && addrs.length > 0;
  const dest = addrs.includes(to) ? to : addrs[0] || '';
  const blocked = mode === 'text' && canSend && optedOut(s, dest);
  const unsubscribed = (c.emails || []).some((e) => (s.emailoptouts || []).some((o) => o.id === String(e.v).toLowerCase()));
  const reset = () => { setBody(''); setSubject(''); setFiles([]); setLater(null); setInbound(false); };
  const send = async () => {
    if (!body.trim() || (mode === 'email' && !subject.trim()) || blocked) return;
    setSending(true);
    try {
      const res = await sendComm(mode, { contactId: c.id, to: dest, body: body.trim(), subject: subject.trim(), copyMe, ...(mode === 'email' ? { attachments: files, sendAt: later || undefined } : {}) });
      if (res.outbox) { dispatch({ type: 'rec/merge', kind: 'outbox', rec: res.outbox }); toast('Scheduled for ' + stamp(res.outbox.sendAt)); }
      else { dispatch({ type: 'activity/add', activity: res }); toast(mode === 'text' ? 'Text sent' : 'Email sent'); }
      reset();
    } catch (e) { toast(e.message); }
    setSending(false);
  };
  const log = () => {
    if (!ok) return;
    if (canSend) { send(); return; }
    const x = mode === 'call' ? { outcome, dir: 'out' } : mode === 'note' ? {} : { dir: inbound ? 'in' : 'out', subject: mode === 'email' ? subject : undefined };
    dispatch({ type: 'activity/add', activity: act(c.id, mode, body.trim() || outcome, { by: s.me, ...x }) });
    if (inbound) dispatch({ type: 'contact/read', id: c.id });
    toast((mode === 'call' ? 'Call' : TL[mode][1]) + ' logged');
    reset();
  };
  const useTemplate = (t) => { setBody(fill(t.body, c, agent)); if (t.subject) setSubject(fill(t.subject, c, agent)); };
  const label = canSend ? (sending ? (later ? 'Scheduling…' : 'Sending…') : mode === 'text' ? 'Send text' : later ? 'Schedule' : 'Send email') : { note: 'Save note', call: 'Log call', text: inbound ? 'Log received text' : 'Log text', email: inbound ? 'Log received email' : 'Log email' }[mode];
  const hint = (mode === 'text' || mode === 'email') && !canSend && !inbound
    ? (!addrs.length ? `No ${mode === 'text' ? 'phone number' : 'email'} on file — this only logs it.` : account && comm && !comm[mode] ? (mode === 'email' ? <>Email isn’t connected — this only logs it. <a href="#email">Connect your email</a></> : 'Texting isn’t set up yet — this only logs it.') : 'This only logs it.')
    : null;
  return (
    <section className={'cmp panel mode-' + mode}>
      <div className="cmp-head">
        <div className="cmp-modes" role="tablist" aria-label="What are you adding?">
          {MODES.map(([k, l, ic]) => <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)} id={'mode-' + k}><Icon name={ic} size={14} />{l}</button>)}
        </div>
        <span className="grow" />
        {(mode === 'email' || mode === 'text') && <label className="cmp-in"><input type="checkbox" checked={inbound} onChange={(e) => setInbound(e.target.checked)} />They sent this</label>}
      </div>
      {canSend && (
        <div className="cmp-row send-to">
          <span className="cmp-lab">To</span>
          {addrs.length > 1 ? <select id="send-to" className="cmp-sel" value={dest} onChange={(e) => setTo(e.target.value)}>{addrs.map((a) => <option key={a} value={a}>{mode === 'text' ? phoneFmt(a) : a}</option>)}</select> : <b>{mode === 'text' ? phoneFmt(dest) : dest}</b>}
          <span className="grow" />
          <span className="dim cmp-from">from {mode === 'text' ? (comm.textNumber ? phoneFmt(comm.textNumber) : 'your Groundwork number') : comm.emailFrom}</span>
        </div>
      )}
      {mode === 'email' && <div className="cmp-row"><span className="cmp-lab">Subject</span><input id="em-subject" className="cmp-subject" placeholder="What’s it about?" value={subject} onChange={(e) => setSubject(e.target.value)} /></div>}
      {canCall && (
        <div className="cmp-row send-to call-row">
          <span className="cmp-lab">Call</span>
          {callNums.length > 1 ? <select id="call-to" className="cmp-sel" value={callDest} onChange={(e) => setCallTo(e.target.value)}>{callNums.map((n) => <option key={n} value={n}>{phoneFmt(n)}</option>)}</select> : <b className="num">{phoneFmt(callDest)}</b>}
          <span className="grow" />
          {comm.phone?.number && comm.phone?.cell
            ? <><span className="dim cmp-from">from {phoneFmt(comm.phone.number)}</span><button type="button" className="btn primary sm" id="call-now" disabled={calling} onClick={callNow}><Icon name="phone" size={14} />{calling ? 'Ringing your cell…' : 'Call now'}</button></>
            : <a href="#email" className="dim" id="call-setup">{comm.phone?.number ? 'Add your cell number to call from Groundwork' : 'Get a business number to call from Groundwork'}</a>}
        </div>
      )}
      {mode === 'call' && <div className="cmp-row outcomes"><span className="cmp-lab">Result</span>{CALL_OUTCOMES.map((o) => <button key={o} className={'oc' + (outcome === o ? ' on' : '')} onClick={() => setOutcome(o)}>{o}</button>)}</div>}
      {blocked && <div className="cmp-warn">{c.first || 'This person'} replied STOP, so texts to them are blocked until they text START.</div>}
      <textarea id="composer-body" ref={ref} className="cmp-body" value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) log(); }}
        placeholder={{ note: `Jot down anything about ${c.first || 'them'}…`, call: 'How did it go? (optional)', text: `Text ${c.first || 'them'}…`, email: `Write to ${c.first || 'them'}…` }[mode]} />
      {mode === 'email' && canSend && files.length > 0 && <div className="cmp-files"><Attachments files={files} setFiles={setFiles} compact /></div>}
      {mode === 'email' && unsubscribed && <div className="cmp-note"><Icon name="info" size={12} /> Unsubscribed from marketing emails. One-to-one emails still go through.</div>}
      <div className="cmp-foot">
        <div className="cmp-tools">
          {templates.length > 0 && <Menu icon="note" label="Templates" className="btn sm ghost" title="Use a template" items={templates.map((t) => ({ label: t.name, onClick: () => useTemplate(t) }))} />}
          {mode === 'email' && canSend && files.length === 0 && <Attachments files={files} setFiles={setFiles} compact />}
          {mode === 'email' && canSend && (later
            ? <span className="pill blue sched-pill"><Icon name="clock" size={12} />Sends {stamp(later)}<button className="icon-btn xs" aria-label="Send now instead" onClick={() => setLater(null)}><Icon name="x" size={11} /></button></span>
            : picking ? <input className="input sm auto" type="datetime-local" id="send-later-at" autoFocus onChange={(e) => { if (e.target.value) { setLater(new Date(e.target.value).toISOString()); setPicking(false); } }} onBlur={() => setPicking(false)} />
            : <Menu icon="clock" label="Send later" className="btn sm ghost" title="Send later" items={[
              { label: 'Tomorrow at 8:00 AM', onClick: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); setLater(d.toISOString()); } },
              { label: 'Monday at 8:00 AM', onClick: () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(8, 0, 0, 0); setLater(d.toISOString()); } },
              { label: 'Pick a date & time…', onClick: () => setPicking(true) },
            ]} />)}
          {mode === 'email' && canSend && <label className="cmp-in"><input type="checkbox" checked={copyMe} onChange={(e) => setCopyMe(e.target.checked)} />Copy me</label>}
          {hint && <span className="cmp-hint">{hint}</span>}
        </div>
        <span className="grow" />
        <span className="cmp-kbd dim">⌘/Ctrl ↵</span>
        <button className="btn primary" id="composer-go" disabled={!ok || sending || blocked || (canSend && mode === 'email' && !subject.trim())} onClick={log}>{label}</button>
      </div>
    </section>
  );
}

/* ---------- history ---------- */
const FILTERS = [['all', 'Everything'], ['email', 'Emails'], ['text', 'Texts'], ['call', 'Calls'], ['note', 'Notes'], ['appt', 'Appointments'], ['sys', 'Updates']];
const dayLabel = (iso) => { const d = dayDiff(iso); return d === 0 ? 'Today' : d === -1 ? 'Yesterday' : new Date(iso).toLocaleDateString('en-US', { weekday: d > -7 ? 'long' : undefined, month: 'short', day: 'numeric', year: new Date(iso).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined }); };
function History({ c }) {
  const { s, dispatch, toast } = useApp();
  const [filter, setFilter] = useState('all');
  const mine = s.activities.filter((a) => a.contactId === c.id);
  const count = (k) => (k === 'all' ? mine.length : mine.filter((a) => (k === 'sys' ? SYS.includes(a.type) : a.type === k)).length);
  const acts = mine.filter((a) => filter === 'all' || (filter === 'sys' ? SYS.includes(a.type) : a.type === filter)).sort((a, b) => b.at.localeCompare(a.at));
  const stats = new Map((s.emailstats || []).map((x) => [x.id, x]));
  const scheduled = (s.outbox || []).filter((o) => o.contactId === c.id && o.status === 'scheduled' && !o.blastId).sort((a, b) => a.sendAt.localeCompare(b.sendAt));
  const cancelOut = async (o) => { try { const r = await fetch('/api/comm/cancel', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: o.id }) }); const d = await r.json(); if (!r.ok) throw new Error(d.error); dispatch({ type: 'rec/merge', kind: 'outbox', rec: d.outbox }); toast('Scheduled email cancelled'); } catch (e) { toast(e.message || 'Couldn’t cancel'); } };
  let lastDay = '';
  const VERB = { call: 'logged a call', text: (a) => (a.dir === 'in' ? 'texted' : 'sent a text'), email: (a) => (a.dir === 'in' ? 'emailed' : 'sent an email'), note: 'added a note', appt: 'set an appointment', stage: 'changed the stage', deal: 'updated a deal', plan: '', lead: '' };
  return (
    <section className="hist panel">
      <div className="hist-h">
        <h2>History</h2>
        <div className="hist-f" role="tablist" aria-label="Filter history">
          {FILTERS.filter(([k]) => k === 'all' || count(k) > 0 || k === filter).map(([k, l]) => <button key={k} role="tab" aria-selected={filter === k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}<span className="n">{count(k)}</span></button>)}
        </div>
      </div>
      <div className="hist-list">
        {scheduled.map((o) => (
          <div className="hi scheduled" key={o.id}>
            <span className="hi-ic email"><Icon name="clock" size={13} /></span>
            <div className="hi-main">
              <div className="hi-line"><b>Scheduled email</b><span className="dim">sends {stamp(o.sendAt)}</span><span className="grow" /><button className="btn xs ghost" onClick={() => cancelOut(o)}>Cancel</button></div>
              <div className="hi-subj">{o.subject}</div>
              <div className="hi-body">{o.body}</div>
            </div>
          </div>
        ))}
        {acts.map((a) => {
          const day = dayLabel(a.at); const showDay = day !== lastDay; lastDay = day;
          const who = a.dir === 'in' ? (c.first || fullName(c)) : a.by ? userName(s, a.by) : (TL[a.type] || TL.note)[1];
          const v = VERB[a.type]; const verb = isEscrowEmail(a) ? 'sent the open-escrow email' : typeof v === 'function' ? v(a) : v || '';
          const st = a.trackId ? stats.get(a.trackId) : null;
          return (
            <React.Fragment key={a.id}>
              {showDay && <div className="hi-day">{day}</div>}
              <div className={'hi' + (a.dir === 'in' ? ' inbound' : '') + (a.type === 'note' ? ' is-note' : '')}>
                <span className={'hi-ic ' + a.type}><Icon name={(TL[a.type] || TL.note)[0]} size={13} /></span>
                <div className="hi-main">
                  <div className="hi-line">
                    <b>{who}</b>{verb && <span className="dim">{verb}</span>}
                    {a.type === 'call' && a.live && <span className="tagl blue">{a.dir === 'in' ? 'Ringing' : 'Calling'}</span>}
                    {a.outcome && <span className={'tagl ' + (a.outcome === 'Talked' ? 'good' : a.outcome === 'Bad Number' ? 'bad' : '')}>{a.outcome}</span>}
                    {a.type === 'text' && a.sent && a.status && <span className={'tagl ' + (['failed', 'undelivered'].includes(a.status) ? 'bad' : a.status === 'delivered' ? 'good' : '')} title={a.error || ''}>{TEXT_STATUS[a.status] || a.status}{a.error ? ' · ' + a.error : ''}</span>}
                    {a.type === 'email' && a.trackId && (st?.opens ? <span className="tagl blue" title={`First opened ${stamp(st.firstOpen)}${st.lastOpen ? ', last ' + stamp(st.lastOpen) : ''}`}>Opened{st.opens > 1 ? ' ' + st.opens + '×' : ''}{st.clicks?.length ? ' · clicked a link' : ''}</span> : <span className="tagl" title="Not opened yet (or their email app blocks images)">Not opened yet</span>)}
                    {a.synced && <span className="tagl">via {a.synced === 'google' ? 'Gmail' : 'Outlook'}</span>}
                    {a.blastId && <span className="tagl">Blast</span>}
                    {a.runId && a.type === 'email' && a.sent && <span className="tagl">Automated</span>}
                    <span className="grow" />
                    <span className="dim hi-time">{time(a.at)}</span>
                  </div>
                  {a.subject && <div className="hi-subj">{a.subject}</div>}
                  {a.type === 'email' && (a.dir === 'in' ? a.from : a.to) && <div className="hi-to">{a.dir === 'in' ? 'From' : 'To'}: {a.dir === 'in' ? a.from : a.to}{isEscrowEmail(a) && <span className="dim"> · not sent to {c.first || fullName(c)}</span>}</div>}
                  <Clamp text={a.body} full={a.full} />
                  {a.recording && <audio className="vm-audio" controls preload="none" src={'/api/comm/recording/' + a.id}>Voicemail</audio>}
                  {a.attachments?.length > 0 && <div className="tl-att">{a.attachments.map((f, i) => <span key={i} className="att"><Icon name="note" size={12} />{f.name}</span>)}</div>}
                </div>
              </div>
            </React.Fragment>
          );
        })}
        {!acts.length && !scheduled.length && <div className="empty">Nothing here yet. Log a call, add a note, or send a message above.</div>}
      </div>
    </section>
  );
}
// Long messages fold to a few lines; synced emails can also show the whole thread quoted below the reply.
export function Clamp({ text, full }) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const shown = all && full ? full : text;
  const long = String(shown || '').length > 420 || String(shown || '').split('\n').length > 6;
  return (
    <div className={'hi-body' + (long && !open ? ' clamp' : '')}>
      {shown}
      {(long || full) && (
        <span className="more-row">
          {long && <button className="linkish more" onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Show more'}</button>}
          {full && <button className="linkish more" onClick={() => { setAll(!all); setOpen(true); }}>{all ? 'Hide earlier messages' : 'Show full email'}</button>}
        </span>
      )}
    </div>
  );
}

/* ---------- side panel: up next / profile / deals ---------- */
const SIDE_TABS = [['next', 'Up next'], ['profile', 'Profile'], ['deals', 'Deals & files']];
function SidePanel({ c }) {
  const { s } = useApp();
  const [tab, setTab] = useState(() => { try { return localStorage.getItem('gw:lead-tab') || 'next'; } catch { return 'next'; } });
  const pick = (t) => { setTab(t); try { localStorage.setItem('gw:lead-tab', t); } catch {} };
  const n = { next: openTasks(s, c.id).length + s.appts.filter((a) => a.contactId === c.id && dayDiff(a.start) >= 0).length, deals: (s.transactions || []).filter((t) => t.contactId === c.id).length + s.deals.filter((d) => d.contactId === c.id).length };
  return (
    <aside className="lead-side">
      <div className="panel pcard key-info">
        <Section id="details" icon="list" title="Details">
          <dl className="kv info-kv">
            {GROUPS.details.map((f) => <InlineField key={f.label} c={c} f={f} />)}
            <dt>Tags</dt><dd><Tags c={c} /></dd>
          </dl>
        </Section>
      </div>
      <div className="side-tabs" role="tablist">
        {SIDE_TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => pick(k)} id={'side-' + k}>{l}{n[k] ? <span className="n">{n[k]}</span> : null}</button>)}
      </div>
      {tab === 'next' && <><TasksBox c={c} /><ApptBox c={c} /><PlansBox c={c} /><ActivityBox c={c} /></>}
      {tab === 'profile' && (
        <div className="panel pcard">
          <Section id="rel" icon="people" title="Relationships" onAdd={() => document.getElementById('rel-name')?.focus()} addLabel="Add relationship"><Relationships c={c} /></Section>
          <Section id="financing" icon="money" title="Financing"><FieldRows c={c} fields={GROUPS.financing} /></Section>
          <Section id="background" icon="info" title="Background"><Background c={c} /></Section>
          <Section id="collab" icon="user" title="Collaborators"><Collaborators c={c} /></Section>
          <Section id="custom" icon="sliders" title="More fields" defaultOpen={false} count={`${['contact', 'buying', 'selling', 'personal', ...(c.sides.includes('com') ? ['commercial'] : [])].reduce((t, g) => t + filledCount(c, GROUPS[g]), 0)}`}>
            <CustomFields c={c} />
          </Section>
        </div>
      )}
      {tab === 'deals' && <><TxBox c={c} /><DealsBox c={c} /></>}
    </aside>
  );
}

const REL_TYPES = ['Spouse', 'Partner', 'Co-buyer', 'Parent', 'Child', 'Sibling', 'Friend', 'Referral source', 'Other'];
function Relationships({ c }) {
  const { s, dispatch, toast } = useApp();
  const rels = c.relationships || [];
  const [name, setName] = useState('');
  const [type, setType] = useState('Spouse');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [editing, setEditing] = useState(null);
  const [ev, setEv] = useState({ email: '', phone: '' });
  const okEmail = (v) => !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
  const reset = () => { setName(''); setEmail(''); setPhone(''); };
  const save = () => {
    const n = name.trim(); if (!n || !okEmail(email)) return;
    const match = s.contacts.find((x) => x.id !== c.id && fullName(x).toLowerCase() === n.toLowerCase());
    dispatch({ type: 'contact/update', id: c.id, patch: { relationships: [...rels, { name: n, type, contactId: match?.id || null, email: email.trim(), phone: phone.replace(/\D/g, '') }] } });
    reset(); toast('Relationship added');
  };
  const saveEdit = (i) => {
    if (!okEmail(ev.email)) return;
    dispatch({ type: 'contact/update', id: c.id, patch: { relationships: rels.map((r, j) => (j === i ? { ...r, email: ev.email.trim(), phone: ev.phone.replace(/\D/g, '') } : r)) } });
    setEditing(null); toast('Saved');
  };
  return (
    <div className="rels">
      {rels.length ? rels.map((r, i) => { const info = relInfo(s, r); return (
        <div className="rel" key={i}>
          <span className="rel-av">{(r.name[0] || '?').toUpperCase()}</span>
          <div className="grow" style={{ minWidth: 0 }}>
            {r.contactId ? <a href={'#person-' + r.contactId}>{r.name}</a> : r.name}
            <div className="dim" style={{ fontSize: 12 }}>{r.type}{info.email && editing !== i ? ' · ' + info.email : ''}{info.phone && editing !== i ? ' · ' + phoneFmt(info.phone) : ''}</div>
            {editing === i ? (
              <div className="rel-edit">
                <input className="input sm" aria-label={r.name + ' email'} type="email" placeholder="Email" value={ev.email} onChange={(e) => setEv({ ...ev, email: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(i); if (e.key === 'Escape') setEditing(null); }} autoFocus />
                <input className="input sm" aria-label={r.name + ' phone'} type="tel" placeholder="Phone" value={ev.phone} onChange={(e) => setEv({ ...ev, phone: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(i); if (e.key === 'Escape') setEditing(null); }} />
                <ConfirmButtons onSave={() => saveEdit(i)} onCancel={() => setEditing(null)} disabled={!okEmail(ev.email)} />
              </div>
            ) : !info.email && !r.contactId && <button className="linkish rel-addmail" onClick={() => { setEditing(i); setEv({ email: r.email || '', phone: r.phone || '' }); }}>Add email / phone</button>}
          </div>
          {editing !== i && !r.contactId && (info.email || info.phone) && <button className="icon-btn xs" aria-label={'Edit ' + r.name} onClick={() => { setEditing(i); setEv({ email: r.email || '', phone: r.phone ? phoneFmt(r.phone) : '' }); }}><Icon name="edit" size={12} /></button>}
          <button className="icon-btn xs" aria-label={'Remove ' + r.name} onClick={() => dispatch({ type: 'contact/update', id: c.id, patch: { relationships: rels.filter((_, j) => j !== i) } })}><Icon name="x" size={12} /></button>
        </div>); }) : <div className="dim pad-s">No relationships</div>}
      <div className="rel-add">
        <input id="rel-name" className="input sm" placeholder="Name" list="rel-people" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        <datalist id="rel-people">{s.contacts.filter((x) => x.id !== c.id).slice(0, 200).map((x) => <option key={x.id} value={fullName(x)} />)}</datalist>
        <select id="rel-type" className="input sm" value={type} onChange={(e) => setType(e.target.value)} aria-label="Relationship">{REL_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
        {name.trim() && <ConfirmButtons onSave={save} onCancel={reset} disabled={!okEmail(email)} />}
      </div>
      {name.trim() && !s.contacts.some((x) => x.id !== c.id && fullName(x).toLowerCase() === name.trim().toLowerCase()) && (
        <div className="rel-add rel-add2">
          <input id="rel-email" className="input sm" type="email" placeholder="Email (for signing)" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
          <input id="rel-phone" className="input sm" type="tel" placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        </div>
      )}
    </div>
  );
}

function Tags({ c }) {
  const { s, dispatch } = useApp();
  const [v, setV] = useState('');
  const [open, setOpen] = useState(false);
  const has = (t) => c.tags.some((x) => x.toLowerCase() === t.toLowerCase());
  const all = [...new Set([...TAGS.map((t) => t.tag), ...s.contacts.flatMap((x) => x.tags)])].filter((t) => !has(t));
  const put = (t) => { t = t.trim(); if (t && !has(t)) dispatch({ type: 'contact/update', id: c.id, patch: { tags: [...c.tags, t] } }); setV(''); };
  const add = () => put(v);
  const std = TAGS.filter((t) => !has(t.tag));
  return (
    <div className="chips tag-box">
      {c.tags.map((t) => <span className={'tag' + (t.toLowerCase() === 'hot' ? ' hot' : '')} key={t}>{t}<button aria-label={'Remove ' + t} onClick={() => dispatch({ type: 'contact/update', id: c.id, patch: { tags: c.tags.filter((x) => x !== t) } })}><Icon name="x" size={10} /></button></span>)}
      <input id="tag-add" className="tag-input" placeholder="Add tag" list="tag-opts" value={v} onChange={(e) => setV(e.target.value)} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={(e) => { if (e.key === 'Enter') add(); if (e.key === 'Escape') { setV(''); e.target.blur(); } }} />
      {v.trim() && <ConfirmButtons onSave={add} onCancel={() => setV('')} />}
      <datalist id="tag-opts">{all.map((t) => <option key={t} value={t} />)}</datalist>
      {open && !v.trim() && std.length > 0 && (
        <div className="tag-suggest" role="listbox" aria-label="Standard tags">
          {std.map((t) => <button key={t.tag} type="button" role="option" className="tag-opt" onMouseDown={(e) => { e.preventDefault(); put(t.tag); }} title={t.hint}>+ {t.tag}</button>)}
        </div>
      )}
    </div>
  );
}

function Background({ c }) {
  const { dispatch, toast } = useApp();
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(c.background || '');
  useEffect(() => setV(c.background || ''), [c.id, c.background]);
  if (!editing) return <button className={'inline-val bg-val' + (c.background ? '' : ' is-empty')} onClick={() => setEditing(true)}>{c.background || 'Add background'}</button>;
  return (
    <div className="col" style={{ gap: 8 }}>
      <textarea id="bg" className="input" style={{ minHeight: 80 }} value={v} placeholder="Motivation, family, timing, what matters to them…" onChange={(e) => setV(e.target.value)} autoFocus />
      <div><ConfirmButtons onSave={() => { dispatch({ type: 'contact/update', id: c.id, patch: { background: v } }); toast('Saved'); setEditing(false); }} onCancel={() => { setV(c.background || ''); setEditing(false); }} /></div>
    </div>
  );
}

function CustomFields({ c }) {
  const { sides = ['res', 'com'] } = useApp();
  const groups = [['contact', 'More contact info'], ['buying', 'Buying'], ['selling', 'Selling'], ...(c.sides.includes('com') && sides.includes('com') ? [['commercial', 'Commercial']] : []), ['personal', 'Personal']];
  return groups.map(([g, title]) => (
    <div key={g} className="cf-group">
      <div className="cf-t">{title}<span className="dim">{filledCount(c, GROUPS[g])}/{GROUPS[g].length}</span></div>
      <FieldRows c={c} fields={GROUPS[g]} />
    </div>
  ));
}

function SideCard({ icon, title, onAdd, addLabel, children, extra }) {
  return (
    <div className="panel scard">
      <div className="scard-h"><Icon name={icon} size={15} /><span className="grow">{title}</span>{extra}{onAdd && <button className="add-link" onClick={onAdd} aria-label={addLabel} title={addLabel}><Icon name="plus" size={13} />Add</button>}</div>
      {children}
    </div>
  );
}

function TasksBox({ c }) {
  const { s, dispatch, open } = useApp();
  const ts = openTasks(s, c.id);
  return (
    <SideCard icon="tasks" title="Tasks" onAdd={() => open({ kind: 'task', contactId: c.id })} addLabel="Add task">
      {ts.length ? <div className="list">{ts.map((t) => (
        <div className="li tight" key={t.id}>
          <button className="task-check" onClick={() => dispatch({ type: 'task/toggle', id: t.id })} aria-label="Mark done"><Icon name="check" size={12} stroke={3} /></button>
          <div className="grow" style={{ cursor: 'pointer' }} onClick={() => open({ kind: 'task', task: t })}><div className="ellipsis">{t.title}</div><div className={'when' + dueTone(t.due)}>{t.type} · {due(t.due)}{t.runId && ' · plan'}</div></div>
        </div>
      ))}</div> : <div className="scard-empty warn-text">No upcoming tasks. Add one so they don't slip.</div>}
    </SideCard>
  );
}

function ApptBox({ c }) {
  const { s, open } = useApp();
  const upcoming = s.appts.filter((a) => a.contactId === c.id && dayDiff(a.start) >= 0).sort((a, b) => a.start.localeCompare(b.start));
  return (
    <SideCard icon="appt" title="Appointments" onAdd={() => open({ kind: 'appt', contactId: c.id })} addLabel="Add appointment">
      {upcoming.length ? <div className="list">{upcoming.map((a) => (
        <div className="li tight click" key={a.id} onClick={() => open({ kind: 'appt', appt: a })}>
          <div className="date-tile"><b>{new Date(a.start).getDate()}</b><span>{new Date(a.start).toLocaleDateString('en-US', { month: 'short' })}</span></div>
          <div className="grow"><div className="ellipsis">{a.title}</div><div className="dim" style={{ fontSize: 12 }}>{time(a.start)} · {a.location || a.type}</div></div>
        </div>
      ))}</div> : <div className="scard-empty">No upcoming appointments</div>}
    </SideCard>
  );
}

function TxBox({ c }) {
  const { s, open } = useApp();
  const txs = (s.transactions || []).filter((t) => t.contactId === c.id).sort((a, b) => (a.status === 'Open' ? 0 : 1) - (b.status === 'Open' ? 0 : 1) || b.created.localeCompare(a.created));
  return (
    <SideCard icon="folder" title="Transactions" onAdd={() => open({ kind: 'tx', contactId: c.id })} addLabel="Start transaction">
      {txs.map((t) => { const p = txProgress(s, t); return (
        <a key={t.id} className="deal-box tx-box" href={'#tx-' + t.id}>
          <div className="row"><b className="grow ellipsis">{t.name}</b><span className="pill xs">{TX_TYPES[t.type]?.name.replace('Residential ', '').replace('Commercial ', 'Com. ')}</span></div>
          <div className="bar" style={{ margin: '7px 0 5px' }}><i style={{ width: p.pct + '%', background: p.pct === 100 ? 'var(--good)' : undefined }} /></div>
          <div className="row muted" style={{ fontSize: 12.5 }}><span>{t.status !== 'Open' ? t.status : `${p.approved}/${p.required} docs approved`}</span><span className="grow" />{p.waiting > 0 && <span>{p.waiting} to review</span>}{p.fix > 0 && <span className="bad">{p.fix} to fix</span>}</div>
        </a>); })}
      {!txs.length && <div className="scard-empty">No transactions yet. <button className="linkish" onClick={() => open({ kind: 'tx', contactId: c.id })}>Start one</button></div>}
    </SideCard>
  );
}

function DealsBox({ c }) {
  const { s, open } = useApp();
  const ds = allDeals(s).filter((d) => d.contactId === c.id && !d.virtual);
  return (
    <SideCard icon="deal" title="Deals" onAdd={() => open({ kind: 'deal', contactId: c.id })} addLabel="Add deal">
      {ds.map((d) => {
        const st = PIPELINES[d.pipeline]?.stages || [];
        return (
          <div key={d.id} className="deal-box" onClick={() => open({ kind: 'deal', deal: s.deals.find((x) => x.id === d.id) })}>
            <div className="row"><b className="grow ellipsis">{d.name}</b>{(s.transactions || []).some((t) => t.dealId === d.id) && <a href={'#tx-' + (s.transactions || []).find((t) => t.dealId === d.id).id} onClick={(e) => e.stopPropagation()} title="Transaction file" className="icon-btn xs"><Icon name="folder" size={13} /></a>}<span className="pill xs">{PIPELINES[d.pipeline]?.name}</span></div>
            <div className="stage-track">{st.map((x, i) => <i key={x} className={i <= st.indexOf(d.stage) ? 'on' : ''} />)}</div>
            <div className="row muted" style={{ fontSize: 12.5 }}><span>{d.stage}</span><span className="grow" /><span className="num">{moneyFull(d.price)}</span></div>
          </div>
        );
      })}
      {!ds.length && <div className="scard-empty">No deals yet</div>}
    </SideCard>
  );
}

function Collaborators({ c }) {
  const { s, dispatch, toast } = useApp();
  const ids = c.collaborators || [];
  const avail = s.users.filter((u) => u.id !== c.agentId && !ids.includes(u.id));
  return (
    <div>
      {ids.length ? <div className="list">{ids.map((id) => (
        <div className="li tight" key={id}><span className="rel-av">{userName(s, id)[0]}</span><span className="grow">{userName(s, id)}</span><button className="icon-btn xs" aria-label="Remove" onClick={() => dispatch({ type: 'contact/update', id: c.id, patch: { collaborators: ids.filter((x) => x !== id) } })}><Icon name="x" size={12} /></button></div>
      ))}</div> : <div className="dim pad-s">Nobody else is working with {c.first || 'them'}.</div>}
      {avail.length > 0 && <Menu className="btn sm ghost" icon="plus" label="Add teammate" items={avail.map((u) => ({ label: u.name, onClick: () => { dispatch({ type: 'contact/update', id: c.id, patch: { collaborators: [...ids, u.id] } }); toast(u.name + ' added'); } }))} />}
    </div>
  );
}

function PlansBox({ c }) {
  const { s, dispatch, toast } = useApp();
  const runs = (c.runs || []).filter((r) => r.status !== 'stopped');
  return (
    <SideCard icon="plan" title="Action plans" extra={<Menu className="add-link" icon="plus" label="Start" title="Start an action plan" items={s.plans.map((p) => ({ label: p.name, onClick: () => { dispatch({ type: 'plan/apply', contactId: c.id, planId: p.id }); toast('Action plan started'); } }))} />}>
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
      })}</div> : <div className="scard-empty">No action plans running</div>}
    </SideCard>
  );
}

// Their own actions: inquiries, form fills and replies.
function ActivityBox({ c }) {
  const { s } = useApp();
  const items = s.activities.filter((a) => a.contactId === c.id && (a.type === 'lead' || a.dir === 'in')).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  return (
    <SideCard icon="lead" title="What they’ve done">
      {items.length ? <div className="list">{items.map((a) => (
        <div className="li tight" key={a.id}><div className="grow"><div className="ellipsis">{a.type === 'lead' ? a.body.split('\n')[0] : 'Replied: ' + a.body}</div><div className="dim" style={{ fontSize: 12 }}>{stamp(a.at)}</div></div></div>
      ))}</div> : <div className="scard-empty">No activity yet</div>}
    </SideCard>
  );
}
