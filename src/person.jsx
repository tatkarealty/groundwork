import { useApp, go, openTasks, userName, dueTone, lastActivity, relInfo, allDeals } from './ctx.js';
import { Icon, Side, Menu, ConfirmButtons, ConfirmSelect } from './ui.jsx';
import { STAGES, PIPELINES, CALL_OUTCOMES, fullName, phoneFmt, primaryPhone, primaryEmail, ago, due, stamp, time, moneyFull, fill, dayDiff } from './lib.js';
import { act } from './store.js';
import { GROUPS, addressField, InlineField, FieldRows, filledCount } from './details.jsx';
import { txProgress } from './tx.jsx';
import { useComm, sendComm, TEXT_STATUS, optedOut } from './comm.js';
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

// The order of the People list you came from, so ← and → move through it like FUB.
export const listOrder = { ids: [] };

/* A collapsible profile section: icon, title, optional + button, like FUB. */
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
        {onAdd && <button className="round-add" onClick={onAdd} aria-label={addLabel || 'Add'} title={addLabel}><Icon name="plus" size={14} stroke={2.4} /></button>}
        <button className="psec-chev" onClick={toggle} aria-label={open ? 'Collapse ' + title : 'Expand ' + title}><Icon name={open ? 'up' : 'down'} size={14} /></button>
      </div>
      {open && <div className="psec-b">{children}</div>}
    </section>
  );
}

export function Person({ c }) {
  const { s, dispatch, open, toast, account } = useApp();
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
  // Owners reassign to anyone; team leads within their team; agents can't reassign.
  const role = account?.role;
  const canAssign = !account || role === 'owner' || role === 'lead';
  const assignable = role === 'lead' ? s.users.filter((u) => u.team === account.team || u.id === c.agentId) : s.users;
  const update = (patch, msg) => { dispatch({ type: 'contact/update', id: c.id, patch }); if (msg) toast(msg); };
  const pos = listOrder.ids.indexOf(c.id);

  return (
    <div className="person3 fub-profile">
      <div className="col">
        <div className="panel pcard">
          <Header c={c} />
          <Section id="rel" icon="people" title="Relationships" onAdd={() => document.getElementById('rel-name')?.focus()} addLabel="Add relationship"><Relationships c={c} /></Section>
          <Section id="details" icon="list" title="Details">
            <dl className="kv fub-kv">
              <dt>Stage</dt><dd><ConfirmSelect id="pp-stage" value={c.stage} onSave={(v) => update({ stage: v }, 'Stage updated')}>{STAGES.map((x) => <option key={x}>{x}</option>)}</ConfirmSelect></dd>
              <dt>Assigned to</dt><dd>{canAssign ? <ConfirmSelect id="pp-agent" value={c.agentId} onSave={(v) => update({ agentId: v }, 'Reassigned')}>{assignable.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</ConfirmSelect> : <span className="pp-static">{agent?.name || 'Unassigned'}</span>}</dd>
              {GROUPS.details.map((f) => <InlineField key={f.label} c={c} f={f} />)}
              <dt>Tags</dt><dd><Tags c={c} /></dd>
            </dl>
          </Section>
          <Section id="financing" icon="money" title="Financing"><FieldRows c={c} fields={GROUPS.financing} /></Section>
          <Section id="background" icon="info" title="Background"><Background c={c} /></Section>
          <Section id="custom" icon="sliders" title="Custom Fields" defaultOpen={false} count={`${['contact', 'buying', 'selling', 'personal', ...(c.sides.includes('com') ? ['commercial'] : [])].reduce((t, g) => t + filledCount(c, GROUPS[g]), 0)}`}>
            <CustomFields c={c} />
          </Section>
          <DeletePerson c={c} />
        </div>
      </div>

      <Timeline c={c} agent={agent} />

      <div className="col">
        <TasksBox c={c} />
        <ApptBox c={c} />
        <TxBox c={c} />
        <DealsBox c={c} />
        <Collaborators c={c} />
        <PlansBox c={c} />
        <ActivityBox c={c} />
        {pos >= 0 && <div className="nav-hint">Press <kbd>←</kbd> or <kbd>→</kbd> for the previous or next person ({pos + 1} of {listOrder.ids.length})</div>}
      </div>
    </div>
  );
}

function Header({ c }) {
  const { open, toast } = useApp();
  const copy = (v) => { try { navigator.clipboard.writeText(v).then(() => toast('Copied'), () => {}); } catch (e) {} };
  return (
    <div className="phead">
      <div className="row" style={{ alignItems: 'center', gap: 12 }}>
        <span className="big-av" style={{ background: colorFor(c) }}>{initials(c)}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          <button className="p-name name-edit" onClick={() => open({ kind: 'person', contact: c })} title="Edit name">{fullName(c)}<Icon name="edit" size={13} /></button>
          <div className={'p-sub' + (c.lastComm ? '' : ' bad')}>{c.lastComm ? 'Last communication ' + ago(c.lastComm).toLowerCase() : 'No communication yet'}</div>
        </div>
      </div>
      <div className="contact-lines">
        {(c.phones || []).map((p, i) => (
          <div className="cline" key={'p' + i}>
            <Icon name="phone" size={14} />
            <a href={'tel:' + p.v} className="num">{phoneFmt(p.v)}</a><span className="dim">({(p.label || 'phone').toLowerCase()})</span>
            <span className="grow" />
            <a className="icon-btn xs" href={'sms:' + p.v} aria-label="Text" title="Text"><Icon name="text" size={12} /></a>
            <button className="icon-btn xs" onClick={() => copy(phoneFmt(p.v))} aria-label="Copy phone" title="Copy"><Icon name="copy" size={12} /></button>
          </div>
        ))}
        {(c.emails || []).map((m, i) => (
          <div className="cline" key={'e' + i}>
            <Icon name="mail" size={14} />
            <a href={'mailto:' + m.v} className="ellipsis">{m.v}</a>
            <span className="grow" />
            <button className="icon-btn xs" onClick={() => copy(m.v)} aria-label="Copy email" title="Copy"><Icon name="copy" size={12} /></button>
          </div>
        ))}
        <div className="cline"><Icon name="home" size={14} /><div className="grow"><InlineField c={c} f={addressField} emptyText="Add address" bare /></div></div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 4 }}>{c.sides.map((x) => <span key={x} className="pill xs"><Side side={x} />{x === 'res' ? 'Residential' : 'Commercial'}</span>)}</div>
        <button className="btn sm start-tx" id="start-tx" onClick={() => open({ kind: 'tx', contactId: c.id })}><Icon name="folder" size={14} />Start transaction</button>
      </div>
    </div>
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
  const all = [...new Set(s.contacts.flatMap((x) => x.tags))].filter((t) => !c.tags.includes(t));
  const add = () => { const t = v.trim(); if (t && !c.tags.includes(t)) dispatch({ type: 'contact/update', id: c.id, patch: { tags: [...c.tags, t] } }); setV(''); };
  return (
    <div className="chips">
      {c.tags.map((t) => <span className="tag" key={t}>{t}<button aria-label={'Remove ' + t} onClick={() => dispatch({ type: 'contact/update', id: c.id, patch: { tags: c.tags.filter((x) => x !== t) } })}><Icon name="x" size={10} /></button></span>)}
      <input id="tag-add" className="tag-input" placeholder="Add tag" list="tag-opts" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
      {v.trim() && <ConfirmButtons onSave={add} onCancel={() => setV('')} />}
      <datalist id="tag-opts">{all.map((t) => <option key={t} value={t} />)}</datalist>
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

function DeletePerson({ c }) {
  const { dispatch, toast } = useApp();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="del-person">
      {confirm
        ? <span className="row" style={{ gap: 8, flexWrap: 'wrap' }}><span className="muted">Delete {fullName(c)} and their tasks, notes and deals?</span><button className="btn sm danger" onClick={() => { dispatch({ type: 'contact/delete', id: c.id }); toast('Person deleted'); go('people'); }}>Delete</button><button className="btn sm ghost" onClick={() => setConfirm(false)}>Cancel</button></span>
        : <button className="linkish danger" onClick={() => setConfirm(true)}><Icon name="trash" size={13} />Delete person</button>}
    </div>
  );
}

function Timeline({ c, agent }) {
  const { s, dispatch, toast, account } = useApp();
  const comm = useComm(account);
  const [mode, setMode] = useState('note');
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
  const [filter, setFilter] = useState('all');
  const templates = s.templates.filter((t) => t.kind.toLowerCase() === mode);
  const mine = s.activities.filter((a) => a.contactId === c.id);
  const count = (k) => mine.filter((a) => (k === 'sys' ? SYS.includes(a.type) : a.type === k)).length;
  const acts = mine.filter((a) => filter === 'all' || (filter === 'sys' ? SYS.includes(a.type) : a.type === filter)).sort((a, b) => b.at.localeCompare(a.at));
  const ok = mode === 'call' || body.trim();
  // Real sending when it's set up (and this isn't logging something they sent you).
  const addrs = mode === 'email' ? (c.emails || []).map((e) => e.v) : mode === 'text' ? (c.phones || []).map((p) => p.v) : [];
  const canSend = !inbound && (mode === 'email' ? comm?.email : mode === 'text' ? comm?.text : false) && addrs.length > 0;
  const dest = addrs.includes(to) ? to : addrs[0] || '';
  const blocked = mode === 'text' && canSend && optedOut(s, dest);
  const unsubscribed = (c.emails || []).some((e) => (s.emailoptouts || []).some((o) => o.id === String(e.v).toLowerCase()));
  const stats = new Map((s.emailstats || []).map((x) => [x.id, x]));
  const scheduled = (s.outbox || []).filter((o) => o.contactId === c.id && o.status === 'scheduled' && !o.blastId).sort((a, b) => a.sendAt.localeCompare(b.sendAt));
  const cancelOut = async (o) => { try { const r = await fetch('/api/comm/cancel', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: o.id }) }); const d = await r.json(); if (!r.ok) throw new Error(d.error); dispatch({ type: 'rec/merge', kind: 'outbox', rec: d.outbox }); toast('Scheduled email cancelled'); } catch (e) { toast(e.message || 'Couldn’t cancel'); } };
  const send = async () => {
    if (!body.trim() || (mode === 'email' && !subject.trim()) || blocked) return;
    setSending(true);
    try {
      const res = await sendComm(mode, { contactId: c.id, to: dest, body: body.trim(), subject: subject.trim(), copyMe, ...(mode === 'email' ? { attachments: files, sendAt: later || undefined } : {}) });
      if (res.outbox) { dispatch({ type: 'rec/merge', kind: 'outbox', rec: res.outbox }); toast('Scheduled for ' + stamp(res.outbox.sendAt)); }
      else { dispatch({ type: 'activity/add', activity: res }); toast(mode === 'text' ? 'Text sent' : 'Email sent'); }
      setBody(''); setSubject(''); setFiles([]); setLater(null);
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
    setBody(''); setSubject(''); setInbound(false);
  };
  const useTemplate = (t) => { setBody(fill(t.body, c, agent)); if (t.subject) setSubject(t.subject); };
  const TABS = [['note', 'Create Note', 'edit'], ['email', 'Send Email', 'mail'], ['text', 'Text', 'text'], ['call', 'Log Call', 'phone']];
  const FILTERS = [['all', 'All', 'list'], ['email', null, 'mail'], ['text', null, 'text'], ['call', null, 'phone'], ['note', null, 'note'], ['appt', null, 'appt'], ['sys', null, 'stage']];
  const FILTER_NAMES = { email: 'Emails', text: 'Texts', call: 'Calls', note: 'Notes', appt: 'Appointments', sys: 'Updates' };
  return (
    <div className="col">
      <div className={'panel composer-card mode-' + mode}>
        <div className="ctabs" role="tablist">
          {TABS.map(([k, l, ic]) => <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}><Icon name={ic} size={14} />{l}</button>)}
        </div>
        <div className="composer">
          {mode === 'call' && <div className="chips">{CALL_OUTCOMES.map((o) => <button key={o} className={'chip' + (outcome === o ? ' on' : '')} onClick={() => setOutcome(o)}>{o}</button>)}</div>}
          {(mode === 'text' || mode === 'email') && (
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              {templates.length > 0 && <Menu label="Templates" icon="note" items={templates.map((t) => ({ label: t.name, onClick: () => useTemplate(t) }))} />}
              <label className="row dim" style={{ gap: 6, fontSize: 13 }}><input type="checkbox" checked={inbound} onChange={(e) => setInbound(e.target.checked)} />They sent this (inbound)</label>
            </div>
          )}
          {canSend && (
            <div className="row send-to" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className="dim">To</span>
              {addrs.length > 1 ? <select id="send-to" className="input sm auto" value={dest} onChange={(e) => setTo(e.target.value)}>{addrs.map((a) => <option key={a} value={a}>{mode === 'text' ? phoneFmt(a) : a}</option>)}</select> : <b>{mode === 'text' ? phoneFmt(dest) : dest}</b>}
              <span className="dim">· from {mode === 'text' ? (comm.textNumber ? phoneFmt(comm.textNumber) : 'your Groundwork number') : comm.emailFrom}</span>
              {mode === 'email' && <label className="row dim" style={{ gap: 5, fontSize: 13 }}><input type="checkbox" checked={copyMe} onChange={(e) => setCopyMe(e.target.checked)} />Send me a copy</label>}
            </div>
          )}
          {blocked && <div className="banner warn-banner">{c.first || 'This person'} replied STOP, so texts to them are blocked. They can text START to opt back in.</div>}
          {mode === 'email' && <input id="em-subject" className="input" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />}
          <textarea id="composer-body" className="input" value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) log(); }}
            placeholder={{ note: 'Add notes about ' + (c.first || 'this person') + '…', call: 'What did you talk about?', text: `Text to ${c.first}…`, email: `Email to ${c.first}…` }[mode]} />
          {mode === 'email' && canSend && (
            <div className="row em-extras" style={{ gap: 8, flexWrap: 'wrap' }}>
              <Attachments files={files} setFiles={setFiles} compact />
              <span className="grow" />
              {later ? <span className="pill blue sched-pill"><Icon name="clock" size={12} />Sends {stamp(later)}<button className="icon-btn xs" aria-label="Send now instead" onClick={() => setLater(null)}><Icon name="x" size={11} /></button></span>
                : picking ? <input className="input sm auto" type="datetime-local" id="send-later-at" autoFocus onChange={(e) => { if (e.target.value) { setLater(new Date(e.target.value).toISOString()); setPicking(false); } }} onBlur={() => setPicking(false)} />
                : <Menu label="Send later" icon="clock" items={[
                  { label: 'Tomorrow at 8:00 AM', onClick: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); setLater(d.toISOString()); } },
                  { label: 'Monday at 8:00 AM', onClick: () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(8, 0, 0, 0); setLater(d.toISOString()); } },
                  { label: 'Pick a date & time…', onClick: () => setPicking(true) },
                ]} />}
            </div>
          )}
          {mode === 'email' && unsubscribed && <div className="dim" style={{ fontSize: 12.5 }}><Icon name="info" size={12} /> {c.first || 'This person'} unsubscribed from marketing emails (blasts and automated plan emails). One-to-one emails still go through.</div>}
          <div className="row">
            <span className="dim grow" style={{ fontSize: 12 }}>{(mode === 'text' || mode === 'email') && !canSend && !inbound ? (!addrs.length ? `No ${mode === 'text' ? 'phone number' : 'email'} on file — this logs the message only.` : account && comm && !comm[mode] ? `${mode === 'text' ? 'Texting' : 'Email'} isn’t set up yet — this logs the message only.` : 'Logs the message here.') : canSend ? '⌘/Ctrl + Enter to send' : '⌘/Ctrl + Enter to save'}</span>
            <button className="btn primary" id="composer-go" disabled={!ok || sending || blocked || (canSend && mode === 'email' && !subject.trim())} onClick={log}>{canSend ? (sending ? (later ? 'Scheduling…' : 'Sending…') : mode === 'text' ? 'Send Text' : later ? 'Schedule Email' : 'Send Email') : { note: 'Create Note', call: 'Log Call', text: inbound ? 'Log received text' : 'Log Text', email: inbound ? 'Log received email' : 'Log Email' }[mode]}</button>
          </div>
        </div>
      </div>
      <div className="panel">
        <div className="tl-tabs" role="tablist" aria-label="Filter history">
          {FILTERS.map(([k, l, ic]) => (
            <button key={k} role="tab" aria-selected={filter === k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)} title={FILTER_NAMES[k] || 'All'} aria-label={(FILTER_NAMES[k] || 'All') + (k !== 'all' ? ' ' + count(k) : '')}>
              <Icon name={ic} size={14} />{l || <span className="num">{count(k)}</span>}
            </button>
          ))}
        </div>
        <div className="timeline">
          {scheduled.map((o) => (
            <div className="tl scheduled" key={o.id}>
              <span className="tl-ic email"><Icon name="clock" size={14} /></span>
              <div style={{ minWidth: 0 }}>
                <div className="tl-meta"><b>Scheduled email</b><span>sends {stamp(o.sendAt)}</span><span className="grow" /><button className="btn xs ghost" onClick={() => cancelOut(o)}>Cancel</button></div>
                <div className="tl-subj">{o.subject}</div>
                <div className="tl-body">{o.body}</div>
              </div>
            </div>
          ))}
          {acts.map((a) => (
            <div className={'tl' + (a.dir === 'in' ? ' inbound' : '')} key={a.id}>
              <span className={'tl-ic ' + a.type}><Icon name={(TL[a.type] || TL.note)[0]} size={14} /></span>
              <div style={{ minWidth: 0 }}>
                <div className="tl-meta">
                  <b>{a.by ? userName(s, a.by) : (TL[a.type] || TL.note)[1]}</b>
                  <span>{a.by ? { call: 'logged a call', text: a.dir === 'in' ? 'received a text' : 'sent a text', email: a.dir === 'in' ? 'received an email' : 'sent an email', note: 'added a note', appt: 'set an appointment', stage: 'changed the stage', deal: 'updated a deal', plan: 'action plan', lead: '' }[a.type] || '' : ''}</span>
                  {a.dir === 'in' && <span className="pill blue xs">Received</span>}
                  {a.type === 'text' && a.sent && a.status && <span className={'pill xs ' + (['failed', 'undelivered'].includes(a.status) ? 'bad' : a.status === 'delivered' ? 'good' : '')} title={a.error || ''}>{TEXT_STATUS[a.status] || a.status}{a.error ? ' · ' + a.error : ''}</span>}
                  {a.type === 'email' && a.sent && <span className="pill xs good">Sent</span>}
                  {a.type === 'email' && a.synced && <span className="pill xs" title="Picked up from the connected mailbox">{a.synced === 'google' ? 'Gmail' : 'Outlook'}</span>}
                  {a.type === 'email' && a.trackId && (() => { const st = stats.get(a.trackId); if (!st?.opens) return <span className="pill xs dim" title="Not opened yet (or their email app blocks images)">Not opened</span>; return <span className="pill xs blue" title={`First opened ${stamp(st.firstOpen)}${st.lastOpen ? ', last ' + stamp(st.lastOpen) : ''}`}>Opened{st.opens > 1 ? ' ' + st.opens + '×' : ''}{st.clicks?.length ? ' · clicked' : ''}</span>; })()}
                  {a.blastId && <span className="pill xs">Blast</span>}
                  {a.runId && a.type === 'email' && a.sent && <span className="pill xs">Automated</span>}
                  {a.outcome && <span className={'pill xs ' + (a.outcome === 'Talked' ? 'good' : a.outcome === 'Bad Number' ? 'bad' : '')}>{a.outcome}</span>}
                  <span className="grow" />
                  <span>{stamp(a.at)}</span>
                </div>
                {a.subject && <div className="tl-subj">{a.subject}</div>}
                <div className={'tl-body' + (a.type === 'note' ? ' note-body' : '')}>{a.body}</div>
                {a.attachments?.length > 0 && <div className="tl-att">{a.attachments.map((f, i) => <span key={i} className="att"><Icon name="note" size={12} />{f.name}</span>)}</div>}
              </div>
            </div>
          ))}
          {!acts.length && <div className="empty">Nothing here yet.</div>}
        </div>
      </div>
    </div>
  );
}

function SideCard({ icon, title, onAdd, addLabel, children, extra }) {
  return (
    <div className="panel scard">
      <div className="scard-h"><Icon name={icon} size={15} /><span className="grow">{title}</span>{extra}{onAdd && <button className="round-add" onClick={onAdd} aria-label={addLabel} title={addLabel}><Icon name="plus" size={14} stroke={2.4} /></button>}</div>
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
    <SideCard icon="user" title="Collaborators" extra={avail.length ? <Menu className="round-add" icon="plus" label="" title="Add collaborator" items={avail.map((u) => ({ label: u.name, onClick: () => { dispatch({ type: 'contact/update', id: c.id, patch: { collaborators: [...ids, u.id] } }); toast(u.name + ' added'); } }))} /> : null}>
      {ids.length ? <div className="list">{ids.map((id) => (
        <div className="li tight" key={id}><span className="rel-av">{userName(s, id)[0]}</span><span className="grow">{userName(s, id)}</span><button className="icon-btn xs" aria-label="Remove" onClick={() => dispatch({ type: 'contact/update', id: c.id, patch: { collaborators: ids.filter((x) => x !== id) } })}><Icon name="x" size={12} /></button></div>
      ))}</div> : <div className="scard-empty">No collaborators</div>}
    </SideCard>
  );
}

function PlansBox({ c }) {
  const { s, dispatch, toast } = useApp();
  const runs = (c.runs || []).filter((r) => r.status !== 'stopped');
  return (
    <SideCard icon="plan" title="Action Plans" extra={<Menu className="round-add" icon="plus" label="" title="Start an action plan" items={s.plans.map((p) => ({ label: p.name, onClick: () => { dispatch({ type: 'plan/apply', contactId: c.id, planId: p.id }); toast('Action plan started'); } }))} />}>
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

// Their own actions: inquiries, form fills and replies (FUB's "Activity").
function ActivityBox({ c }) {
  const { s } = useApp();
  const items = s.activities.filter((a) => a.contactId === c.id && (a.type === 'lead' || a.dir === 'in')).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  return (
    <SideCard icon="lead" title="Activity">
      {items.length ? <div className="list">{items.map((a) => (
        <div className="li tight" key={a.id}><div className="grow"><div className="ellipsis">{a.type === 'lead' ? a.body.split('\n')[0] : 'Replied: ' + a.body}</div><div className="dim" style={{ fontSize: 12 }}>{stamp(a.at)}</div></div></div>
      ))}</div> : <div className="scard-empty">No activity yet</div>}
    </SideCard>
  );
}
