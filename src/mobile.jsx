// The phone layout: bottom tabs (Inbox · People · Tasks · Calendar · More) and phone-first
// screens. Used in the iPhone app and on narrow screens; desktop keeps the full layout.
// Same data and actions as the desktop screens (store.js reducer, comm.js for calls/texts/email).
import { useApp, go, SMART, listTest, contactOf, userName, lastActivity } from './ctx.js';
import { Icon } from './ui.jsx';
import { STAGES, STAGE_TONE, CALL_OUTCOMES, fullName, phoneFmt, primaryPhone, primaryEmail, ago, due, stamp, time, dayDiff, sameDay, startOfDay, DAY, iso, uid, fill } from './lib.js';
import { act } from './store.js';
import { useComm, sendComm, optedOut, isEscrowEmail, TEXT_STATUS } from './comm.js';
import { Clamp } from './person.jsx';

const { useState, useEffect, useRef, useMemo } = React;

/* ---------- when to use the phone layout ---------- */
const FULL_KEY = 'gw:full-site';
const narrow = () => typeof matchMedia !== 'undefined' && matchMedia('(max-width: 700px)').matches;
const wantsFull = () => { try { return localStorage.getItem(FULL_KEY) === '1'; } catch { return false; } };
export function useMobile() {
  const [m, setM] = useState(() => narrow() && !wantsFull());
  useEffect(() => {
    const q = matchMedia('(max-width: 700px)');
    const f = () => setM(q.matches && !wantsFull());
    q.addEventListener ? q.addEventListener('change', f) : q.addListener(f);
    window.addEventListener('gw:layout', f);
    return () => { q.removeEventListener ? q.removeEventListener('change', f) : q.removeListener(f); window.removeEventListener('gw:layout', f); };
  }, []);
  return m;
}
export const setFullSite = (on) => { try { on ? localStorage.setItem(FULL_KEY, '1') : localStorage.removeItem(FULL_KEY); } catch {} window.dispatchEvent(new Event('gw:layout')); };

/* ---------- small pieces ---------- */
const COLORS = ['#e8774a', '#4eaddd', '#8b7cf6', '#3fb97a', '#e3a33b', '#ec5f56', '#2fb3a6', '#c56cd6'];
const colorFor = (c) => COLORS[[...(c?.id || '')].reduce((t, ch) => t + ch.charCodeAt(0), 0) % COLORS.length];
const initials = (c) => ((c?.first || '?')[0] + ((c?.last || '')[0] || '')).toUpperCase();
const Av = ({ c, size = 40 }) => <span className="m-av" style={{ background: colorFor(c), width: size, height: size, fontSize: size * 0.38 }}>{initials(c)}</span>;
const Stage = ({ stage }) => <span className={'m-stage tone-' + (STAGE_TONE[stage] || 'none')}>{stage}</span>;
const digits = (p) => String(p || '').replace(/[^\d+]/g, '');
const dayLabel = (t) => { const d = dayDiff(t); return d === 0 ? 'Today' : d === -1 ? 'Yesterday' : d === 1 ? 'Tomorrow' : new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); };

function Sheet({ title, onClose, children, footer }) {
  useEffect(() => { document.body.classList.add('m-noscroll'); return () => document.body.classList.remove('m-noscroll'); }, []);
  return (
    <div className="m-scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="m-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="m-sheet-h"><button className="m-link" onClick={onClose}>Cancel</button><b>{title}</b><span className="m-sheet-end">{footer}</span></div>
        <div className="m-sheet-b">{children}</div>
      </div>
    </div>
  );
}

/* ---------- the frame: header + bottom tabs ---------- */
export function MobileShell({ base, arg, desktopScreen, title }) {
  const { s, open, sync } = useApp();
  const unread = s.contacts.filter((c) => c.unread).length;
  const dueCount = s.tasks.filter((t) => !t.done && t.agentId === s.me && dayDiff(t.due) <= 0).length;
  const tab = base === 'person' || base === 'people' || base === 'commercial' ? 'people' : base === 'inbox' ? 'inbox' : base === 'tasks' ? 'tasks' : base === 'calendar' ? 'calendar' : 'more';
  const ready = ['local', 'synced', 'empty'].includes(sync.mode);
  let screen;
  if (!ready) screen = sync.mode === 'error' ? <div className="m-empty">{sync.error || 'Couldn’t load your data.'}</div> : <div className="m-empty">Loading…</div>;
  else if (base === 'person') { const c = contactOf(s, arg); screen = c ? <MPerson key={c.id} c={c} /> : <><MHead title="Person" back="#people" /><div className="m-empty">This person no longer exists.</div></>; }
  else if (base === 'inbox' && arg) { const c = contactOf(s, arg); screen = c ? <MConversation key={c.id} c={c} /> : <MInbox />; }
  else if (base === 'inbox') screen = <MInbox />;
  else if (base === 'tasks') screen = <MTasks />;
  else if (base === 'calendar') screen = <MAgenda />;
  else if (base === 'more') screen = <MMore />;
  else if (base === 'people' || base === '' ) screen = <MPeople />;
  else screen = <><MHead title={title} back="#more" /><div className="m-desk">{desktopScreen}</div></>;
  return (
    <div className="m-app">
      {screen}
      <nav className="m-tabs" aria-label="Main">
        <TabLink id="inbox" on={tab} icon="inbox" label="Inbox" badge={unread} />
        <TabLink id="people" on={tab} icon="people" label="People" />
        <TabLink id="tasks" on={tab} icon="tasks" label="Tasks" badge={dueCount} />
        <TabLink id="calendar" on={tab} icon="cal" label="Calendar" />
        <TabLink id="more" on={tab} icon="menu" label="More" />
      </nav>
    </div>
  );
}
const TabLink = ({ id, on, icon, label, badge }) => (
  <a href={'#' + id} className={'m-tab' + (on === id ? ' on' : '')} aria-current={on === id ? 'page' : undefined}>
    <span className="m-tab-ic"><Icon name={icon} size={22} stroke={on === id ? 2.1 : 1.7} />{badge ? <span className="m-badge">{badge > 99 ? '99+' : badge}</span> : null}</span>
    <span>{label}</span>
  </a>
);

function MHead({ title, back, right, sub }) {
  return (
    <header className="m-head">
      <span className="m-head-l">{back && <a href={back} className="m-back" aria-label="Back" onClick={(e) => { if (history.length > 1 && back === 'history') { e.preventDefault(); history.back(); } }}><Icon name="back" size={22} /></a>}</span>
      <span className="m-head-t"><b className="ellipsis">{title}</b>{sub && <span className="ellipsis">{sub}</span>}</span>
      <span className="m-head-r">{right}</span>
    </header>
  );
}

/* ---------- People ---------- */
const QUICK = ['all', 'hot', 'new', 'back', 'appts', 'clients', 'escrow', 'mine', 'notask'];
let peopleMemo = { list: 'all', q: '' };
function MPeople() {
  const { s, open } = useApp();
  const [list, setList] = useState(peopleMemo.list);
  const [q, setQ] = useState(peopleMemo.q);
  const [limit, setLimit] = useState(60);
  useEffect(() => { peopleMemo = { list, q }; }, [list, q]);
  const lists = QUICK.map((id) => SMART.find((l) => l.id === id)).filter(Boolean);
  const counts = useMemo(() => Object.fromEntries(lists.map((l) => [l.id, l.id === 'all' ? 0 : s.contacts.filter((c) => l.test(c, s)).length])), [s.contacts, s.activities, s.tasks]);
  const needle = q.trim().toLowerCase();
  const nd = needle.replace(/\D/g, '');
  const rows = useMemo(() => {
    const test = listTest(s, list);
    return s.contacts
      .filter((c) => (needle ? c.stage !== 'Trash' || list === 'trash' : test(c)))
      .filter((c) => !needle || fullName(c).toLowerCase().includes(needle) || (c.emails || []).some((e) => e.v.toLowerCase().includes(needle)) || (nd.length >= 3 && (c.phones || []).some((p) => p.v.replace(/\D/g, '').includes(nd))))
      .sort((a, b) => (lastActivity(s, b.id) || b.created || '').localeCompare(lastActivity(s, a.id) || a.created || ''));
  }, [s.contacts, s.activities, list, needle]);
  return (
    <>
      <MHead title="People" right={<button className="m-icon" onClick={() => open({ kind: 'person' })} aria-label="Add person"><Icon name="plus" size={22} /></button>} />
      <div className="m-search"><Icon name="search" size={16} /><input type="search" placeholder="Search name, phone or email" value={q} onChange={(e) => { setQ(e.target.value); setLimit(60); }} aria-label="Search people" />{q && <button className="m-icon sm" onClick={() => setQ('')} aria-label="Clear search"><Icon name="x" size={14} /></button>}</div>
      {!needle && <div className="m-chips" role="tablist" aria-label="Lists">
        {lists.map((l) => <button key={l.id} role="tab" aria-selected={list === l.id} className={'m-chip' + (list === l.id ? ' on' : '')} onClick={() => { setList(l.id); setLimit(60); }}>{l.label}{counts[l.id] ? <span className="n">{counts[l.id]}</span> : null}</button>)}
      </div>}
      {!needle && SMART.find((l) => l.id === list)?.desc && <p className="m-hint">{SMART.find((l) => l.id === list).desc}</p>}
      <div className="m-list">
        {rows.slice(0, limit).map((c) => <PersonRow key={c.id} c={c} />)}
        {rows.length > limit && <button className="m-more" onClick={() => setLimit(limit + 100)}>Show more ({rows.length - limit})</button>}
        {!rows.length && <div className="m-empty">{needle ? 'No one matches that.' : 'Nobody on this list right now.'}</div>}
      </div>
    </>
  );
}
function PersonRow({ c }) {
  const { s } = useApp();
  const phone = primaryPhone(c);
  return (
    <div className={'m-row' + (c.unread ? ' unread' : '')}>
      <a href={'#person-' + c.id} className="m-row-main">
        <Av c={c} />
        <span className="m-row-txt">
          <span className="m-row-1"><b className="ellipsis">{fullName(c)}</b>{c.unread && <span className="m-dot" aria-label="Unread" />}</span>
          <span className="m-row-2"><Stage stage={c.stage} /><span className={'ellipsis' + (c.lastComm ? '' : ' bad')}>{c.lastComm ? 'Contacted ' + ago(c.lastComm).toLowerCase() : 'Not contacted'}{c.agentId !== s.me ? ' · ' + userName(s, c.agentId) : ''}</span></span>
        </span>
      </a>
      {phone && <a className="m-row-call" href={'tel:' + digits(phone)} aria-label={'Call ' + fullName(c)}><Icon name="phone" size={18} /></a>}
    </div>
  );
}

/* ---------- Person ---------- */
function MPerson({ c }) {
  const { s, dispatch, open, toast, account } = useApp();
  const comm = useComm(account);
  const [tab, setTab] = useState('activity');
  const [sheet, setSheet] = useState(null);
  useEffect(() => { if (c.unread) dispatch({ type: 'contact/read', id: c.id }); }, [c.id]);
  const phone = primaryPhone(c), email = primaryEmail(c);
  const tasks = s.tasks.filter((t) => !t.done && t.contactId === c.id).sort((a, b) => a.due.localeCompare(b.due));
  const appts = s.appts.filter((a) => a.contactId === c.id && dayDiff(a.start) >= 0).sort((a, b) => a.start.localeCompare(b.start));
  const bridge = comm?.voice && comm?.phone?.number && comm?.phone?.cell;
  const call = async () => {
    if (!phone) return;
    if (bridge) {
      try { const a = await sendComm('call', { contactId: c.id, to: phone }); dispatch({ type: 'activity/add', activity: a }); toast(`Answer your cell. We’ll connect you to ${c.first || 'them'}.`); } catch (e) { toast(e.message); }
      return;
    }
    location.href = 'tel:' + digits(phone);
    setTimeout(() => setSheet('log-call'), 600);
  };
  return (
    <>
      <MHead title={fullName(c)} back="#people" right={<button className="m-icon" onClick={() => open({ kind: 'person', contact: c })} aria-label="Edit"><Icon name="edit" size={19} /></button>} />
      <section className="m-hero">
        <Av c={c} size={64} />
        <h1>{fullName(c)}</h1>
        <label className={'m-stage-pick tone-' + (STAGE_TONE[c.stage] || 'none')}>
          <select value={c.stage} onChange={(e) => { dispatch({ type: 'contact/update', id: c.id, patch: { stage: e.target.value } }); toast('Stage updated'); }} aria-label="Stage">{STAGES.map((x) => <option key={x}>{x}</option>)}</select>
          {c.stage}<Icon name="down" size={12} />
        </label>
        <p className="m-hero-meta">{c.lastComm ? 'Last contacted ' + ago(c.lastComm).toLowerCase() : 'Not contacted yet'}{c.source ? ' · ' + c.source : ''}{c.agentId !== s.me ? ' · ' + userName(s, c.agentId) : ''}</p>
        <div className="m-actions">
          <button onClick={call} disabled={!phone}><span><Icon name="phone" size={22} /></span>Call</button>
          <button onClick={() => setSheet('text')} disabled={!phone}><span><Icon name="text" size={22} /></span>Text</button>
          <button onClick={() => setSheet('email')} disabled={!email}><span><Icon name="mail" size={22} /></span>Email</button>
          <button onClick={() => setSheet('note')}><span><Icon name="note" size={22} /></span>Note</button>
        </div>
      </section>
      <div className="m-seg" role="tablist">
        {[['activity', 'Activity'], ['next', 'Up next' + (tasks.length + appts.length ? ` (${tasks.length + appts.length})` : '')], ['details', 'Details']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'activity' && <Timeline c={c} />}
      {tab === 'next' && (
        <div className="m-pad">
          <div className="m-sec-h"><h2>Tasks</h2><button className="m-link" onClick={() => open({ kind: 'task', contactId: c.id })}><Icon name="plus" size={14} />Add task</button></div>
          <div className="m-card">{tasks.length ? tasks.map((t) => <TaskItem key={t.id} t={t} showPerson={false} />) : <div className="m-empty sm">No open tasks.</div>}</div>
          <div className="m-sec-h"><h2>Appointments</h2><button className="m-link" onClick={() => open({ kind: 'appt', contactId: c.id })}><Icon name="plus" size={14} />Add</button></div>
          <div className="m-card">{appts.length ? appts.map((a) => <ApptItem key={a.id} a={a} />) : <div className="m-empty sm">Nothing scheduled.</div>}</div>
        </div>
      )}
      {tab === 'details' && <Details c={c} />}
      {sheet === 'note' && <NoteSheet c={c} onClose={() => setSheet(null)} />}
      {sheet === 'log-call' && <CallLogSheet c={c} onClose={() => setSheet(null)} />}
      {(sheet === 'text' || sheet === 'email') && <MessageSheet c={c} mode={sheet} onClose={() => setSheet(null)} />}
    </>
  );
}

function Details({ c }) {
  const { s, toast } = useApp();
  const copy = (v) => { try { navigator.clipboard.writeText(v).then(() => toast('Copied'), () => {}); } catch {} };
  const addr = [c.address?.street, c.address?.city, c.address?.state, c.address?.zip].filter(Boolean).join(', ') || (typeof c.address === 'string' ? c.address : '');
  const rows = [
    ...(c.phones || []).map((p) => ({ icon: 'phone', label: p.label || 'Phone', v: phoneFmt(p.v), href: 'tel:' + digits(p.v), copy: p.v })),
    ...(c.emails || []).map((e) => ({ icon: 'mail', label: e.label || 'Email', v: e.v, href: 'mailto:' + e.v, copy: e.v })),
    addr && { icon: 'home', label: 'Address', v: addr, href: 'https://maps.apple.com/?q=' + encodeURIComponent(addr) },
    c.source && { icon: 'lead', label: 'Source', v: c.source },
    { icon: 'user', label: 'Agent', v: userName(s, c.agentId) },
    c.timeframe && { icon: 'clock', label: 'Timeframe', v: c.timeframe },
    c.price && { icon: 'money', label: 'Price', v: String(c.price) },
    c.created && { icon: 'plus', label: 'Added', v: new Date(c.created).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) },
  ].filter(Boolean);
  return (
    <div className="m-pad">
      <div className="m-card">
        {rows.map((r, i) => (
          <div className="m-detail" key={i}>
            <Icon name={r.icon} size={16} />
            <span className="m-detail-t"><span className="dim">{r.label}</span>{r.href ? <a href={r.href} target={r.href.startsWith('http') ? '_blank' : undefined} rel="noopener">{r.v}</a> : <span>{r.v}</span>}</span>
            {r.copy && <button className="m-icon sm" onClick={() => copy(r.copy)} aria-label={'Copy ' + r.label}><Icon name="copy" size={14} /></button>}
          </div>
        ))}
      </div>
      {(c.tags || []).length > 0 && <><div className="m-sec-h"><h2>Tags</h2></div><div className="m-tags">{c.tags.map((t) => <span key={t} className="m-tag">{t}</span>)}</div></>}
      {c.background && <><div className="m-sec-h"><h2>Background</h2></div><div className="m-card m-pad-in">{c.background}</div></>}
      <a className="m-full-link" href={'#person-' + c.id} onClick={(e) => { e.preventDefault(); setFullSite(true); }}>Open the full profile (desktop layout)</a>
    </div>
  );
}

const TL_ICON = { call: 'phone', text: 'text', email: 'mail', note: 'note', appt: 'appt', stage: 'stage', lead: 'lead', plan: 'plan', deal: 'deal' };
const VERB = { call: 'Call', text: (a) => (a.dir === 'in' ? 'Text received' : 'Text sent'), email: (a) => (a.dir === 'in' ? 'Email received' : 'Email sent'), note: 'Note', appt: 'Appointment', stage: 'Stage', deal: 'Deal', plan: 'Action plan', lead: 'New inquiry' };
function Timeline({ c }) {
  const { s } = useApp();
  const [n, setN] = useState(40);
  const acts = s.activities.filter((a) => a.contactId === c.id).sort((a, b) => b.at.localeCompare(a.at));
  let last = '';
  return (
    <div className="m-pad">
      {acts.slice(0, n).map((a) => {
        const d = dayLabel(a.at); const show = d !== last; last = d;
        const v = VERB[a.type]; const label = isEscrowEmail(a) ? 'Open-escrow email' : typeof v === 'function' ? v(a) : v || a.type;
        return (
          <React.Fragment key={a.id}>
            {show && <div className="m-day">{d}</div>}
            <div className={'m-tl' + (a.dir === 'in' ? ' in' : '')}>
              <span className={'m-tl-ic t-' + a.type}><Icon name={TL_ICON[a.type] || 'note'} size={14} /></span>
              <div className="m-tl-b">
                <div className="m-tl-1"><b>{label}</b>{a.outcome && <span className={'m-pill' + (a.outcome === 'Talked' ? ' good' : '')}>{a.outcome}</span>}{a.type === 'text' && a.sent && a.status && <span className="m-pill">{TEXT_STATUS[a.status] || a.status}</span>}<span className="grow" /><span className="dim">{time(a.at)}</span></div>
                {a.subject && <div className="m-tl-s">{a.subject}</div>}
                {a.body && a.body !== a.outcome && <div className="m-tl-body"><Clamp text={a.body} full={a.full} /></div>}
                {a.by && a.dir !== 'in' && a.by !== s.me && <div className="dim m-tl-by">{userName(s, a.by)}</div>}
                {a.recording && <audio className="m-audio" controls preload="none" src={'/api/comm/recording/' + a.id}>Voicemail</audio>}
              </div>
            </div>
          </React.Fragment>
        );
      })}
      {acts.length > n && <button className="m-more" onClick={() => setN(n + 60)}>Show older</button>}
      {!acts.length && <div className="m-empty">No activity yet. Call, text or add a note above.</div>}
    </div>
  );
}

function NoteSheet({ c, onClose }) {
  const { s, dispatch, toast } = useApp();
  const [body, setBody] = useState('');
  const save = () => { if (!body.trim()) return; dispatch({ type: 'activity/add', activity: act(c.id, 'note', body.trim(), { by: s.me }) }); toast('Note saved'); onClose(); };
  return (
    <Sheet title="Note" onClose={onClose} footer={<button className="m-link b" disabled={!body.trim()} onClick={save}>Save</button>}>
      <textarea className="m-input m-area" autoFocus placeholder={`Anything to remember about ${c.first || 'them'}…`} value={body} onChange={(e) => setBody(e.target.value)} />
    </Sheet>
  );
}

function CallLogSheet({ c, onClose }) {
  const { s, dispatch, toast } = useApp();
  const [outcome, setOutcome] = useState('');
  const [note, setNote] = useState('');
  const [follow, setFollow] = useState(null);
  const save = () => {
    if (!outcome) return;
    dispatch({ type: 'activity/add', activity: act(c.id, 'call', note.trim() || outcome, { outcome, dir: 'out', by: s.me }) });
    if (follow != null) { const d = new Date(startOfDay() + follow * DAY); d.setHours(10, 0, 0, 0); dispatch({ type: 'task/save', task: { id: uid('t'), title: outcome === 'Talked' ? 'Follow up' : 'Try calling again', type: 'Call', due: iso(d), contactId: c.id, done: false, agentId: c.agentId || s.me } }); }
    toast('Call logged'); onClose();
  };
  return (
    <Sheet title={'Call with ' + (c.first || fullName(c))} onClose={onClose} footer={<button className="m-link b" disabled={!outcome} onClick={save}>Save</button>}>
      <div className="m-label">How did it go?</div>
      <div className="m-opts">{CALL_OUTCOMES.map((o) => <button key={o} className={outcome === o ? 'on' : ''} onClick={() => setOutcome(o)}>{o}</button>)}</div>
      <textarea className="m-input m-area sm" placeholder="Notes (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="m-label">Follow up</div>
      <div className="m-opts">{[[null, 'None'], [1, 'Tomorrow'], [3, 'In 3 days'], [7, 'Next week']].map(([v, l]) => <button key={l} className={follow === v ? 'on' : ''} onClick={() => setFollow(v)}>{l}</button>)}</div>
    </Sheet>
  );
}

function MessageSheet({ c, mode, onClose }) {
  const { s, dispatch, toast, account } = useApp();
  const comm = useComm(account);
  const addrs = mode === 'text' ? (c.phones || []).map((p) => p.v) : (c.emails || []).map((e) => e.v);
  const [to, setTo] = useState(addrs[0] || '');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const live = !!(to && (mode === 'text' ? comm?.text : comm?.email));
  const blocked = mode === 'text' && optedOut(s, to);
  const agent = s.users.find((u) => u.id === c.agentId);
  const templates = s.templates.filter((t) => t.kind.toLowerCase() === mode);
  const ok = body.trim() && (mode !== 'email' || subject.trim()) && !blocked;
  const send = async () => {
    if (!ok) return;
    if (live) {
      setBusy(true);
      try { const r = await sendComm(mode, { contactId: c.id, to, body: body.trim(), subject: subject.trim() }); if (r.outbox) dispatch({ type: 'rec/merge', kind: 'outbox', rec: r.outbox }); else dispatch({ type: 'activity/add', activity: r }); toast(mode === 'text' ? 'Text sent' : 'Email sent'); onClose(); }
      catch (e) { toast(e.message); }
      setBusy(false);
      return;
    }
    // No Groundwork number or mailbox yet: hand off to Messages / Mail and log it here.
    dispatch({ type: 'activity/add', activity: act(c.id, mode, body.trim(), { dir: 'out', by: s.me, subject: mode === 'email' ? subject.trim() : undefined }) });
    location.href = mode === 'text' ? 'sms:' + digits(to) + '&body=' + encodeURIComponent(body.trim()) : 'mailto:' + to + '?subject=' + encodeURIComponent(subject.trim()) + '&body=' + encodeURIComponent(body.trim());
    onClose();
  };
  return (
    <Sheet title={mode === 'text' ? 'Text' : 'Email'} onClose={onClose} footer={<button className="m-link b" disabled={!ok || busy} onClick={send}>{busy ? 'Sending…' : live ? 'Send' : 'Next'}</button>}>
      <div className="m-field"><span>To</span>{addrs.length > 1 ? <select className="m-input" value={to} onChange={(e) => setTo(e.target.value)}>{addrs.map((a) => <option key={a} value={a}>{mode === 'text' ? phoneFmt(a) : a}</option>)}</select> : <b>{mode === 'text' ? phoneFmt(to) : to}</b>}</div>
      {mode === 'email' && <div className="m-field"><span>Subject</span><input className="m-input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What’s it about?" /></div>}
      {blocked && <div className="m-warn">{c.first || 'This person'} replied STOP, so texts are blocked until they text START.</div>}
      <textarea className="m-input m-area" autoFocus placeholder={mode === 'text' ? `Text ${c.first || 'them'}…` : `Write to ${c.first || 'them'}…`} value={body} onChange={(e) => setBody(e.target.value)} />
      {templates.length > 0 && <div className="m-templates"><span className="dim">Templates</span>{templates.map((t) => <button key={t.id} className="m-chip" onClick={() => { setBody(fill(t.body, c, agent)); if (t.subject) setSubject(fill(t.subject, c, agent)); }}>{t.name}</button>)}</div>}
      {!live && <p className="m-hint">{mode === 'text' ? 'Opens Messages with this text ready to send, and logs it here.' : 'Opens Mail with this email ready to send, and logs it here.'}{account && comm && !comm[mode] ? (mode === 'email' ? ' Connect your email in Settings to send from Groundwork.' : ' Texting from Groundwork isn’t set up yet.') : ''}</p>}
    </Sheet>
  );
}

/* ---------- Inbox ---------- */
function MInbox() {
  const { s } = useApp();
  const [tab, setTab] = useState('all');
  const msgs = s.activities.filter((a) => (a.type === 'text' || a.type === 'email') && !isEscrowEmail(a));
  const lastBy = new Map();
  for (const m of msgs) { const p = lastBy.get(m.contactId); if (!p || m.at > p.at) lastBy.set(m.contactId, m); }
  const threads = [...lastBy.entries()].map(([id, last]) => ({ c: contactOf(s, id), last }))
    .filter((t) => t.c && (tab === 'all' || (tab === 'unread' ? t.c.unread : t.c.agentId === s.me)))
    .sort((a, b) => b.last.at.localeCompare(a.last.at));
  return (
    <>
      <MHead title="Inbox" />
      <div className="m-seg">{[['all', 'All'], ['unread', 'Unread'], ['mine', 'Mine']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="m-list">
        {threads.map(({ c, last }) => (
          <a key={c.id} href={'#inbox-' + c.id} className={'m-row m-row-main thread' + (c.unread ? ' unread' : '')}>
            <Av c={c} />
            <span className="m-row-txt">
              <span className="m-row-1"><b className="ellipsis">{fullName(c)}</b><span className="dim m-when">{stamp(last.at)}</span></span>
              <span className="m-row-2"><Icon name={last.type === 'text' ? 'text' : 'mail'} size={13} /><span className="ellipsis">{last.dir === 'out' ? 'You: ' : ''}{last.subject ? last.subject + ' — ' : ''}{last.body}</span></span>
            </span>
            {c.unread && <span className="m-dot" aria-label="Unread" />}
          </a>
        ))}
        {!threads.length && <div className="m-empty">No conversations{tab !== 'all' ? ' here' : ' yet'}.</div>}
      </div>
    </>
  );
}

function MConversation({ c }) {
  const { s, dispatch, toast, account } = useApp();
  const comm = useComm(account);
  const [mode, setMode] = useState(primaryPhone(c) ? 'text' : 'email');
  const [body, setBody] = useState('');
  const [subject, setSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  const msgs = s.activities.filter((a) => a.contactId === c.id && (a.type === 'text' || a.type === 'email') && !isEscrowEmail(a)).sort((a, b) => a.at.localeCompare(b.at));
  useEffect(() => { if (c.unread) dispatch({ type: 'contact/read', id: c.id }); }, [c.id, c.unread]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);
  const dest = mode === 'text' ? primaryPhone(c) : primaryEmail(c);
  const live = !!(dest && (mode === 'text' ? comm?.text : comm?.email));
  const blocked = mode === 'text' && optedOut(s, dest);
  const send = async () => {
    if (!body.trim() || blocked || !dest) return;
    if (mode === 'email' && !subject.trim()) { toast('Add a subject'); return; }
    if (!live) {
      dispatch({ type: 'activity/add', activity: act(c.id, mode, body.trim(), { dir: 'out', by: s.me, subject: mode === 'email' ? subject.trim() : undefined }) });
      location.href = mode === 'text' ? 'sms:' + digits(dest) + '&body=' + encodeURIComponent(body.trim()) : 'mailto:' + dest + '?subject=' + encodeURIComponent(subject.trim()) + '&body=' + encodeURIComponent(body.trim());
      setBody(''); setSubject(''); return;
    }
    setBusy(true);
    try { const a = await sendComm(mode, { contactId: c.id, to: dest, body: body.trim(), subject: subject.trim() }); dispatch({ type: 'activity/add', activity: a }); setBody(''); setSubject(''); }
    catch (e) { toast(e.message); }
    setBusy(false);
  };
  let last = '';
  return (
    <div className="m-convo">
      <MHead title={fullName(c)} sub={phoneFmt(primaryPhone(c)) || primaryEmail(c)} back="#inbox" right={<>
        {primaryPhone(c) && <a className="m-icon" href={'tel:' + digits(primaryPhone(c))} aria-label="Call"><Icon name="phone" size={19} /></a>}
        <a className="m-icon" href={'#person-' + c.id} aria-label="Profile"><Icon name="user" size={19} /></a>
      </>} />
      <div className="m-bubbles">
        {msgs.map((m) => {
          const d = dayLabel(m.at); const show = d !== last; last = d;
          return (
            <React.Fragment key={m.id}>
              {show && <div className="m-day c">{d}</div>}
              <div className={'m-bub ' + (m.dir === 'in' ? 'in' : 'out') + (m.type === 'email' ? ' email' : '')}>
                {m.type === 'email' && <div className="m-bub-s"><Icon name="mail" size={12} />{m.subject || 'Email'}</div>}
                <Clamp text={m.body} full={m.full} />
                <div className="m-bub-t">{time(m.at)}{m.type === 'text' && m.dir !== 'in' && m.status ? ' · ' + (TEXT_STATUS[m.status] || m.status) : ''}</div>
              </div>
            </React.Fragment>
          );
        })}
        {!msgs.length && <div className="m-empty">No messages yet.</div>}
        <div ref={end} />
      </div>
      <div className="m-compose">
        <div className="m-compose-modes">
          {primaryPhone(c) && <button className={mode === 'text' ? 'on' : ''} onClick={() => setMode('text')}>Text</button>}
          {primaryEmail(c) && <button className={mode === 'email' ? 'on' : ''} onClick={() => setMode('email')}>Email</button>}
          {!live && dest && <span className="dim">{mode === 'text' ? 'Opens Messages' : 'Opens Mail'}</span>}
        </div>
        {blocked && <div className="m-warn">{c.first || 'They'} replied STOP. Texts are blocked until they text START.</div>}
        {mode === 'email' && <input className="m-input" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />}
        <div className="m-compose-row">
          <textarea className="m-input" rows={1} placeholder={mode === 'text' ? 'Text message' : 'Email'} value={body} onChange={(e) => setBody(e.target.value)} />
          <button className="m-send" disabled={!body.trim() || busy || blocked || !dest} onClick={send} aria-label="Send"><Icon name="up" size={18} stroke={2.4} /></button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Tasks ---------- */
function TaskItem({ t, showPerson = true }) {
  const { s, dispatch, open } = useApp();
  const c = contactOf(s, t.contactId);
  const d = dayDiff(t.due);
  return (
    <div className={'m-task' + (t.done ? ' done' : '')}>
      <button className={'m-check' + (t.done ? ' on' : '')} onClick={() => dispatch({ type: 'task/toggle', id: t.id })} aria-label={t.done ? 'Mark not done' : 'Mark done'}><Icon name="check" size={13} stroke={3} /></button>
      <button className="m-task-b" onClick={() => (c && showPerson ? go('person-' + c.id) : open({ kind: 'task', task: t }))}>
        <span className="m-task-1 ellipsis">{t.title}</span>
        <span className="m-task-2 ellipsis"><span className="m-ttype">{t.type}</span>{showPerson && c ? fullName(c) : ''}{t.agentId !== s.me ? ' · ' + userName(s, t.agentId) : ''}</span>
      </button>
      <span className={'m-due' + (t.done ? '' : d < 0 ? ' late' : d === 0 ? ' today' : '')}>{due(t.due)}</span>
      {!t.done && c && t.type === 'Call' && primaryPhone(c) && <a className="m-row-call sm" href={'tel:' + digits(primaryPhone(c))} aria-label={'Call ' + fullName(c)}><Icon name="phone" size={16} /></a>}
    </div>
  );
}
function MTasks() {
  const { s, open } = useApp();
  const [view, setView] = useState('open');
  const [mine, setMine] = useState(true);
  const all = s.tasks.filter((t) => (view === 'open' ? !t.done : t.done) && (!mine || t.agentId === s.me));
  const groups = view === 'open'
    ? [['Overdue', (t) => dayDiff(t.due) < 0], ['Today', (t) => dayDiff(t.due) === 0], ['Tomorrow', (t) => dayDiff(t.due) === 1], ['Next 7 days', (t) => dayDiff(t.due) > 1 && dayDiff(t.due) <= 7], ['Later', (t) => dayDiff(t.due) > 7]]
    : [['Completed', () => true]];
  const callIds = [...new Set(all.filter((t) => view === 'open' && t.type === 'Call' && dayDiff(t.due) <= 0 && t.contactId).map((t) => t.contactId))];
  return (
    <>
      <MHead title="Tasks" right={<button className="m-icon" onClick={() => open({ kind: 'task' })} aria-label="Add task"><Icon name="plus" size={22} /></button>} />
      <div className="m-seg">
        <button className={view === 'open' ? 'on' : ''} onClick={() => setView('open')}>To do</button>
        <button className={view === 'done' ? 'on' : ''} onClick={() => setView('done')}>Done</button>
      </div>
      <div className="m-filter"><span className="dim">Showing</span><button className={'m-chip' + (mine ? ' on' : '')} onClick={() => setMine(true)}>Mine</button><button className={'m-chip' + (!mine ? ' on' : '')} onClick={() => setMine(false)}>Everyone</button></div>
      {callIds.length > 0 && <button className="m-cta" onClick={() => open({ kind: 'call', ids: callIds })}><Icon name="phone" size={18} />Start calls due ({callIds.length})</button>}
      <div className="m-pad">
        {groups.map(([label, f]) => {
          const ts = all.filter(f).sort((a, b) => (view === 'open' ? a.due.localeCompare(b.due) : (b.doneAt || '').localeCompare(a.doneAt || ''))).slice(0, 150);
          if (!ts.length) return null;
          return (
            <React.Fragment key={label}>
              <div className={'m-sec-h' + (label === 'Overdue' ? ' bad' : '')}><h2>{label}</h2><span className="dim">{ts.length}</span></div>
              <div className="m-card">{ts.map((t) => <TaskItem key={t.id} t={t} />)}</div>
            </React.Fragment>
          );
        })}
        {!all.length && <div className="m-empty">{view === 'open' ? 'You’re all caught up.' : 'Nothing completed yet.'}</div>}
      </div>
    </>
  );
}

/* ---------- Calendar (agenda) ---------- */
function ApptItem({ a, showPerson }) {
  const { s, open } = useApp();
  const c = contactOf(s, a.contactId);
  return (
    <button className="m-appt" onClick={() => open({ kind: 'appt', appt: a })}>
      <span className="m-appt-t">{time(a.start)}</span>
      <span className="m-appt-b"><b className="ellipsis">{a.title}</b><span className="dim ellipsis">{[showPerson && c ? fullName(c) : '', a.location].filter(Boolean).join(' · ') || ' '}</span></span>
    </button>
  );
}
function MAgenda() {
  const { s, open } = useApp();
  const [days, setDays] = useState(14);
  const start = startOfDay();
  const list = [];
  for (let i = 0; i < days; i++) {
    const d = start + i * DAY;
    const ap = s.appts.filter((a) => sameDay(a.start, d)).sort((a, b) => a.start.localeCompare(b.start));
    const tk = s.tasks.filter((t) => !t.done && t.agentId === s.me && sameDay(t.due, d));
    if (i === 0 || ap.length || tk.length) list.push({ d, ap, tk });
  }
  return (
    <>
      <MHead title="Calendar" right={<button className="m-icon" onClick={() => open({ kind: 'appt' })} aria-label="Add appointment"><Icon name="plus" size={22} /></button>} />
      <div className="m-pad">
        {list.map(({ d, ap, tk }) => (
          <React.Fragment key={d}>
            <div className="m-sec-h"><h2>{dayLabel(d)}</h2>{tk.length > 0 && <a href="#tasks" className="dim">{tk.length} {tk.length === 1 ? 'task' : 'tasks'}</a>}</div>
            <div className="m-card">{ap.length ? ap.map((a) => <ApptItem key={a.id} a={a} showPerson />) : <div className="m-empty sm">No appointments.</div>}</div>
          </React.Fragment>
        ))}
        <button className="m-more" onClick={() => setDays(days + 30)}>Show more days</button>
      </div>
    </>
  );
}

/* ---------- More ---------- */
function MMore() {
  const { account, open } = useApp();
  const isOwner = !account || account.role === 'owner';
  const isAdmin = isOwner || account?.role === 'lead';
  const items = [
    ['dashboard', 'dash', 'Dashboard'],
    ['deals', 'board', 'Deals'],
    ['transactions', 'folder', 'Transactions'],
    ['signatures', 'edit', 'Signings'],
    ['capture', 'link', 'Lead pages'],
    ['reporting', 'chart', 'Reporting'],
    ['email', 'mail', 'Email & phone settings'],
    isAdmin && ['admin', 'gear', isOwner ? 'Admin' : 'My team'],
  ].filter(Boolean);
  return (
    <>
      <MHead title="More" />
      <div className="m-pad">
        {account && <div className="m-me"><span className="m-av" style={{ background: '#0099d7', width: 44, height: 44, fontSize: 17 }}>{(account.name || account.email || '?')[0].toUpperCase()}</span><span><b>{account.name || account.email}</b><span className="dim">{account.email}</span></span></div>}
        <div className="m-card">{items.map(([id, ic, l]) => <a key={id} href={'#' + id} className="m-menu"><Icon name={ic} size={19} /><span>{l}</span><Icon name="next" size={16} /></a>)}</div>
        <div className="m-card">
          {account && <button className="m-menu" onClick={() => open({ kind: 'password' })}><Icon name="lock" size={19} /><span>Change password</span><Icon name="next" size={16} /></button>}
          <button className="m-menu" onClick={() => setFullSite(true)}><Icon name="ext" size={19} /><span>Use the full desktop layout</span><Icon name="next" size={16} /></button>
        </div>
        {account && <form method="post" action="/api/auth/logout" className="m-card"><button type="submit" className="m-menu bad"><Icon name="back" size={19} /><span>Sign out</span></button></form>}
      </div>
    </>
  );
}

export const MOBILE_TITLES = { dashboard: 'Dashboard', deals: 'Deals', transactions: 'Transactions', tx: 'Transaction', signatures: 'Signings', capture: 'Lead pages', reporting: 'Reporting', email: 'Email & phone', admin: 'Admin', platform: 'Platform', commercial: 'Commercial' };
