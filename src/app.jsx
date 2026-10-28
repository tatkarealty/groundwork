import { reducer, loadState, saveState, act } from './store.js';
import { Icon, Logo, Side, Avatar, StagePill, Modal, Field } from './ui.jsx';
import {
  RES_STAGES, STAGE_HINT, SOURCES, TASK_TYPES, money, moneyFull, ago, due, dayDiff, shortDate,
  dateInput, fromDateInput, fullName, phoneFmt, daysSince, uid, iso, daysFrom,
} from './lib.js';

const { useState, useMemo, useEffect, useReducer, useContext, createContext } = React;
const Ctx = createContext(null);
const useApp = () => useContext(Ctx);

/* ---------- derived data ---------- */
const OPEN = ['Lead', 'Nurture', 'Active', 'Under Contract'];
function personStage(s, id) {
  const ds = s.deals.filter((d) => d.contactId === id && d.side === 'res');
  const open = ds.filter((d) => OPEN.includes(d.stage));
  if (open.length) return open.reduce((a, d) => (RES_STAGES.indexOf(d.stage) > RES_STAGES.indexOf(a) ? d.stage : a), open[0].stage);
  return ds.length ? 'Closed' : null;
}
const openTasks = (s, id) => s.tasks.filter((t) => !t.done && t.contactId === id).sort((a, b) => a.due.localeCompare(b.due));
const mainDeal = (s, id) => {
  const ds = s.deals.filter((d) => d.contactId === id && d.side === 'res');
  return ds.find((d) => OPEN.includes(d.stage)) || ds[0];
};

const SMART = [
  { id: 'all', label: 'Everyone', test: () => true },
  { id: 'new', label: 'New this week', test: (s, c) => daysSince(c.created) <= 7 },
  { id: 'uncontacted', label: 'Not contacted yet', test: (s, c) => !c.lastContact },
  { id: 'hot', label: 'Active & under contract', test: (s, c) => ['Active', 'Under Contract'].includes(personStage(s, c.id)) },
  { id: 'cold', label: 'Going cold (30+ days)', test: (s, c) => c.lastContact && daysSince(c.lastContact) >= 30 && personStage(s, c.id) !== 'Closed' },
  { id: 'notask', label: 'No next step', test: (s, c) => openTasks(s, c.id).length === 0 && personStage(s, c.id) !== 'Closed' },
  { id: 'past', label: 'Past clients', test: (s, c) => personStage(s, c.id) === 'Closed' },
];

/* ---------- routing ---------- */
function useHash() {
  const read = () => (location.hash || '#today').slice(1);
  const [h, setH] = useState(read);
  useEffect(() => { const f = () => setH(read()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return h;
}
const go = (h) => { location.hash = h; };

/* ---------- app ---------- */
export function App() {
  const [s, dispatch] = useReducer(reducer, null, loadState);
  const [modal, setModal] = useState(null);
  const [toastMsg, setToast] = useState(null);
  const [navOpen, setNavOpen] = useState(false);
  const route = useHash();
  useEffect(() => saveState(s), [s]);
  useEffect(() => { setNavOpen(false); document.querySelector('.main')?.scrollTo(0, 0); }, [route]);
  useEffect(() => { if (!toastMsg) return; const t = setTimeout(() => setToast(null), 2200); return () => clearTimeout(t); }, [toastMsg]);

  const ctx = { s, dispatch, open: setModal, toast: setToast };
  let screen, title;
  if (route.startsWith('person-')) { const c = s.contacts.find((x) => x.id === route.slice(7)); title = c ? fullName(c) : 'Not found'; screen = c ? <Person c={c} /> : <div className="empty">This person was removed.</div>; }
  else if (route === 'people') { title = 'People'; screen = <People />; }
  else if (route === 'pipeline') { title = 'Residential pipeline'; screen = <Pipeline />; }
  else if (route === 'tasks') { title = 'Tasks'; screen = <Tasks />; }
  else if (route === 'commercial') { title = 'Commercial'; screen = <Commercial />; }
  else { title = 'Today'; screen = <Today />; }

  const counts = {
    people: s.contacts.length,
    pipeline: s.deals.filter((d) => d.side === 'res' && OPEN.includes(d.stage)).length,
    tasks: s.tasks.filter((t) => !t.done && dayDiff(t.due) <= 0).length,
  };
  const navKey = route.startsWith('person-') ? 'people' : route;
  const N = ({ id, icon, label, count }) => (
    <a href={'#' + id} className={navKey === id ? 'on' : ''}><Icon name={icon} />{label}{count != null && <span className="count">{count}</span>}</a>
  );

  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        {navOpen && <div className="rail-scrim" onClick={() => setNavOpen(false)} />}
        <aside className={'rail' + (navOpen ? ' open' : '')}>
          <div className="brand"><Logo /><div><div className="brand-word">Groundwork</div><div className="brand-sub">Tatka Realty</div></div></div>
          <nav className="nav" aria-label="Main">
            <N id="today" icon="today" label="Today" />
            <N id="tasks" icon="tasks" label="Tasks" count={counts.tasks || null} />
            <N id="people" icon="people" label="People" count={counts.people} />
            <div className="nav-group"><Side side="res" />Residential</div>
            <N id="pipeline" icon="board" label="Pipeline" count={counts.pipeline} />
            <div className="nav-group"><Side side="com" />Commercial</div>
            <a href="#commercial" className={'soon' + (navKey === 'commercial' ? ' on' : '')}><Icon name="building" />Deals & leases<span className="soon-tag">Next</span></a>
          </nav>
          <div className="me"><Avatar c={{ first: 'Austin', last: 'Tatka' }} /><div><div>Austin Tatka</div><small>Broker / Owner</small></div></div>
        </aside>
        <main className="main">
          <header className="topbar">
            <button className="icon-btn menu-btn" onClick={() => setNavOpen(true)} aria-label="Open menu"><Icon name="menu" size={18} /></button>
            {route.startsWith('person-') && <button className="icon-btn" onClick={() => history.length > 1 ? history.back() : go('people')} aria-label="Back"><Icon name="back" /></button>}
            <h1>{title}</h1>
            <div className="spacer" />
            <Search />
            <button className="btn primary" aria-label="New person" onClick={() => setModal({ kind: 'person' })}><Icon name="plus" /><span className="hide-sm">New person</span></button>
          </header>
          <div className="page">
            {s.sample && <SampleBanner />}
            {screen}
          </div>
        </main>
      </div>
      {modal?.kind === 'person' && <PersonModal edit={modal.contact} onClose={() => setModal(null)} />}
      {modal?.kind === 'deal' && <DealModal deal={modal.deal} contactId={modal.contactId} onClose={() => setModal(null)} />}
      {modal?.kind === 'task' && <TaskModal task={modal.task} contactId={modal.contactId} onClose={() => setModal(null)} />}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </Ctx.Provider>
  );
}

function SampleBanner() {
  const { dispatch, toast } = useApp();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="banner">
      <span className="grow"><b>You're looking at sample data.</b> Names and deals are made up so you can click around. Changes save in this browser.</span>
      {confirm
        ? <><span className="muted">Delete all sample data?</span><button className="btn sm danger" onClick={() => { dispatch({ type: 'clear' }); toast('Sample data cleared'); }}>Yes, start empty</button><button className="btn sm ghost" onClick={() => setConfirm(false)}>Cancel</button></>
        : <button className="btn sm" onClick={() => setConfirm(true)}>Start with my own data</button>}
    </div>
  );
}

function Search() {
  const { s } = useApp();
  const [q, setQ] = useState('');
  const [hl, setHl] = useState(0);
  const res = useMemo(() => {
    const t = q.trim().toLowerCase(); if (!t) return [];
    const digits = t.replace(/\D/g, '');
    return s.contacts.filter((c) => fullName(c).toLowerCase().includes(t) || (c.email || '').toLowerCase().includes(t) || (digits.length >= 3 && (c.phone || '').includes(digits)) || c.tags.some((g) => g.toLowerCase().includes(t))).slice(0, 7);
  }, [q, s.contacts]);
  const pick = (c) => { setQ(''); go('person-' + c.id); };
  return (
    <div className="search">
      <Icon name="search" />
      <input id="global-search" className="input" placeholder="Search name, phone, email, tag" value={q} onChange={(e) => { setQ(e.target.value); setHl(0); }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') setHl((h) => Math.min(h + 1, res.length - 1)); if (e.key === 'ArrowUp') setHl((h) => Math.max(h - 1, 0)); if (e.key === 'Enter' && res[hl]) pick(res[hl]); if (e.key === 'Escape') setQ(''); }} />
      {q && (
        <div className="results">
          {res.length ? res.map((c, i) => (
            <button key={c.id} className={i === hl ? 'hl' : ''} onMouseDown={(e) => { e.preventDefault(); pick(c); }}>
              <Avatar c={c} /><span className="grow"><span className="ellipsis" style={{ display: 'block' }}>{fullName(c)}</span><span className="dim" style={{ fontSize: 12 }}>{phoneFmt(c.phone)}</span></span>
              {personStage(s, c.id) && <StagePill stage={personStage(s, c.id)} />}
            </button>
          )) : <div className="empty" style={{ padding: 12 }}>No one matches “{q}”.</div>}
        </div>
      )}
    </div>
  );
}

/* ---------- Today ---------- */
function Today() {
  const { s } = useApp();
  const res = s.deals.filter((d) => d.side === 'res');
  const newLeads = s.contacts.filter((c) => daysSince(c.created) <= 7);
  const uncontacted = s.contacts.filter((c) => !c.lastContact);
  const active = res.filter((d) => d.stage === 'Active');
  const uc = res.filter((d) => d.stage === 'Under Contract');
  const year = new Date().getFullYear();
  const closed = res.filter((d) => d.stage === 'Closed' && d.closeDate && new Date(d.closeDate).getFullYear() === year);
  const sum = (a, k) => a.reduce((t, d) => t + (Number(d[k]) || 0), 0);
  const nextClose = uc.filter((d) => d.closeDate).sort((a, b) => a.closeDate.localeCompare(b.closeDate))[0];
  const dueNow = s.tasks.filter((t) => !t.done && dayDiff(t.due) <= 0).sort((a, b) => a.due.localeCompare(b.due));
  const cold = s.contacts.filter((c) => SMART[4].test(s, c)).sort((a, b) => a.lastContact.localeCompare(b.lastContact));
  const maxCount = Math.max(1, ...RES_STAGES.map((st) => res.filter((d) => d.stage === st).length));

  return (
    <>
      <div className="kpis">
        <div className="panel kpi"><div className="label">New leads · 7 days</div><div className="v">{newLeads.length}</div><div className="s">{uncontacted.length ? <><b style={{ color: 'var(--bad)' }}>{uncontacted.length}</b> not contacted yet</> : 'Everyone contacted'}</div></div>
        <div className="panel kpi"><div className="label">Active clients</div><div className="v">{active.length}</div><div className="s"><b>{money(sum(active, 'price'))}</b> in price range</div></div>
        <div className="panel kpi"><div className="label">Under contract</div><div className="v">{money(sum(uc, 'price'))}</div><div className="s"><b>{money(sum(uc, 'gci'))}</b> pending GCI{nextClose && <> · next closes {shortDate(nextClose.closeDate)}</>}</div></div>
        <div className="panel kpi"><div className="label">Closed {year}</div><div className="v">{money(sum(closed, 'price'))}</div><div className="s"><b>{money(sum(closed, 'gci'))}</b> GCI · {closed.length} {closed.length === 1 ? 'deal' : 'deals'}</div></div>
      </div>
      <div className="dash">
        <div className="col">
          <div className="panel">
            <div className="panel-h"><h2>Due today</h2><span className="sub">{dueNow.length ? `${dueNow.length} to do` : 'All clear'}</span><div className="end"><a className="btn sm ghost" href="#tasks">All tasks</a></div></div>
            {dueNow.length ? <div className="list">{dueNow.map((t) => <TaskRow key={t.id} t={t} />)}</div> : <div className="empty">Nothing due. Nice.</div>}
          </div>
          <div className="panel">
            <div className="panel-h"><h2>Speed to lead</h2><span className="sub">New people with no call, text or email yet</span></div>
            {uncontacted.length ? <div className="list">{uncontacted.map((c) => <PersonRow key={c.id} c={c} right={<span className="when late">{c.created && daysSince(c.created) === 0 ? 'Came in today' : 'Waiting ' + ago(c.created).replace(' ago', '')}</span>} />)}</div> : <div className="empty">Every lead has been contacted.</div>}
          </div>
        </div>
        <div className="col">
          <div className="panel">
            <div className="panel-h"><h2>Pipeline</h2><div className="end"><a className="btn sm ghost" href="#pipeline">Open board</a></div></div>
            <div className="funnel">
              {RES_STAGES.map((st) => {
                const ds = res.filter((d) => d.stage === st);
                return (
                  <div className="funnel-row" key={st}>
                    <span>{st}</span>
                    <div className="bar"><i style={{ width: (ds.length / maxCount) * 100 + '%', background: st === 'Closed' ? 'var(--fg)' : undefined }} /></div>
                    <span className="num" style={{ textAlign: 'right' }}>{ds.length} · {money(sum(ds, 'price'))}</span>
                    <span className="num dim gci" style={{ textAlign: 'right' }}>{money(sum(ds, 'gci'))}</span>
                  </div>
                );
              })}
              <div className="dim" style={{ fontSize: 12 }}>Count · volume · est. GCI</div>
            </div>
          </div>
          <div className="panel">
            <div className="panel-h"><h2>Upcoming closings</h2></div>
            {uc.length ? <div className="list">{uc.sort((a, b) => (a.closeDate || '').localeCompare(b.closeDate || '')).map((d) => { const c = s.contacts.find((x) => x.id === d.contactId); return <PersonRow key={d.id} c={c} sub={d.area} right={<span className="when">{d.closeDate ? 'COE ' + shortDate(d.closeDate) : 'No COE date'}</span>} />; })}</div> : <div className="empty">Nothing in escrow.</div>}
          </div>
          <div className="panel">
            <div className="panel-h"><h2>Going cold</h2><span className="sub">30+ days since last touch</span></div>
            {cold.length ? <div className="list">{cold.map((c) => <PersonRow key={c.id} c={c} right={<span className="when">{ago(c.lastContact)}</span>} />)}</div> : <div className="empty">No one is going cold.</div>}
          </div>
        </div>
      </div>
    </>
  );
}

function PersonRow({ c, right, sub }) {
  const { s } = useApp();
  if (!c) return null;
  const d = mainDeal(s, c.id);
  return (
    <div className="li click" onClick={() => go('person-' + c.id)}>
      <Avatar c={c} />
      <div className="grow"><div className="ellipsis" style={{ fontWeight: 500 }}>{fullName(c)}</div><div className="dim ellipsis" style={{ fontSize: 12.5 }}>{sub || [c.source, d && `${d.kind} · ${money(d.price)}`].filter(Boolean).join(' · ')}</div></div>
      {right}
    </div>
  );
}

function TaskRow({ t, showPerson = true }) {
  const { s, dispatch, open } = useApp();
  const c = s.contacts.find((x) => x.id === t.contactId);
  const dd = dayDiff(t.due);
  return (
    <div className={'li' + (t.done ? ' done' : '')}>
      <button className={'task-check' + (t.done ? ' done' : '')} onClick={() => dispatch({ type: 'task/toggle', id: t.id })} aria-label={t.done ? 'Mark not done' : 'Mark done'}><Icon name="check" size={12} stroke={3} /></button>
      <span className="ttype hide-sm">{t.type}</span>
      <div className="grow" style={{ cursor: 'pointer' }} onClick={() => open({ kind: 'task', task: t })}>
        <div className="t-title ellipsis">{t.title}</div>
        {showPerson && c && <div className="dim ellipsis" style={{ fontSize: 12.5 }}><a href={'#person-' + c.id} onClick={(e) => e.stopPropagation()} style={{ color: 'inherit' }}>{fullName(c)}</a>{c.phone && ' · ' + phoneFmt(c.phone)}</div>}
      </div>
      <span className={'when' + (!t.done && dd < 0 ? ' late' : !t.done && dd === 0 ? ' today' : '')}>{due(t.due)}</span>
    </div>
  );
}

/* ---------- People ---------- */
function People() {
  const { s } = useApp();
  const [list, setList] = useState('all');
  const [sort, setSort] = useState('recent');
  const lists = SMART.map((l) => ({ ...l, n: s.contacts.filter((c) => l.test(s, c)).length }));
  const cur = SMART.find((l) => l.id === list);
  let rows = s.contacts.filter((c) => cur.test(s, c));
  rows = [...rows].sort((a, b) => sort === 'name' ? fullName(a).localeCompare(fullName(b)) : sort === 'touch' ? (a.lastContact || '').localeCompare(b.lastContact || '') : b.created.localeCompare(a.created));
  return (
    <div className="people-layout">
      <div className="panel lists" role="tablist" aria-label="Smart lists">
        <div className="label">Smart lists</div>
        {lists.map((l) => <button key={l.id} role="tab" aria-selected={list === l.id} className={list === l.id ? 'on' : ''} onClick={() => setList(l.id)}>{l.label}<span className="n">{l.n}</span></button>)}
      </div>
      <div className="panel">
        <div className="panel-h"><h2>{cur.label}</h2><span className="sub">{rows.length} {rows.length === 1 ? 'person' : 'people'}</span>
          <div className="end"><select id="people-sort" className="input" style={{ width: 'auto', padding: '5px 8px' }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="recent">Newest first</option><option value="touch">Longest since contact</option><option value="name">Name A–Z</option></select></div>
        </div>
        {rows.length ? (
          <div className="table-wrap">
            <table className="grid">
              <thead><tr><th>Name</th><th>Stage</th><th>Deal</th><th>Source</th><th>Last touch</th><th>Next step</th></tr></thead>
              <tbody>
                {rows.map((c) => {
                  const st = personStage(s, c.id); const d = mainDeal(s, c.id); const t = openTasks(s, c.id)[0];
                  return (
                    <tr key={c.id} onClick={() => go('person-' + c.id)}>
                      <td><div className="row"><Avatar c={c} /><div style={{ minWidth: 0 }}><div className="row" style={{ gap: 6 }}><span style={{ fontWeight: 500 }}>{fullName(c)}</span>{c.sides.map((x) => <Side key={x} side={x} />)}</div><div className="dim" style={{ fontSize: 12 }}>{phoneFmt(c.phone)}</div></div></div></td>
                      <td>{st ? <StagePill stage={st} /> : <span className="dim">—</span>}</td>
                      <td>{d ? <span>{d.kind} <span className="num muted">{money(d.price)}</span></span> : <span className="dim">—</span>}</td>
                      <td className="muted">{c.source}</td>
                      <td><span className={'when' + (c.lastContact && daysSince(c.lastContact) >= 30 ? ' late' : '')}>{c.lastContact ? ago(c.lastContact) : 'Never'}</span></td>
                      <td>{t ? <span className={'when' + (dayDiff(t.due) < 0 ? ' late' : dayDiff(t.due) === 0 ? ' today' : '')}>{t.type} · {due(t.due)}</span> : <span className="pill warn">None set</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <div className="empty">{s.contacts.length ? 'No one on this list right now.' : 'No people yet. Use “New person” to add your first contact.'}</div>}
      </div>
    </div>
  );
}

/* ---------- Person ---------- */
const TL_ICON = { call: 'phone', text: 'text', email: 'mail', note: 'note', stage: 'stage', lead: 'lead', meeting: 'meeting' };
const TL_LABEL = { call: 'Call', text: 'Text', email: 'Email', note: 'Note', stage: 'Stage', lead: 'Lead', meeting: 'Showing / meeting' };

function Person({ c }) {
  const { s, dispatch, open, toast } = useApp();
  const deals = s.deals.filter((d) => d.contactId === c.id);
  const tasks = openTasks(s, c.id);
  const acts = s.activities.filter((a) => a.contactId === c.id).sort((a, b) => b.at.localeCompare(a.at));
  const [kind, setKind] = useState('call');
  const [body, setBody] = useState('');
  const log = () => {
    if (!body.trim()) return;
    dispatch({ type: 'activity/add', activity: act(c.id, kind, body.trim()) });
    setBody(''); toast(TL_LABEL[kind] + ' logged');
  };
  const copy = (v) => { try { navigator.clipboard.writeText(v).then(() => toast('Copied'), () => {}); } catch (e) {} };
  const digits = (c.phone || '').replace(/\D/g, '');

  return (
    <div className="person">
      <div className="col">
        <div className="panel">
          <div className="p-head">
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <Avatar c={c} lg />
              <div className="grow">
                <div className="p-name">{fullName(c)}</div>
                <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                  {personStage(s, c.id) && <StagePill stage={personStage(s, c.id)} />}
                  {c.sides.map((x) => <span key={x} className="pill"><Side side={x} />{x === 'res' ? 'Residential' : 'Commercial'}</span>)}
                </div>
              </div>
              <button className="btn sm" onClick={() => open({ kind: 'person', contact: c })}>Edit</button>
            </div>
            <div className="actions">
              <a className="btn" href={'tel:' + digits}><Icon name="phone" />Call</a>
              <a className="btn" href={'sms:' + digits}><Icon name="text" />Text</a>
              <a className="btn" href={'mailto:' + (c.email || '')}><Icon name="mail" />Email</a>
            </div>
          </div>
          <dl className="kv" style={{ borderTop: '1px solid var(--line)', margin: 0 }}>
            <dt>Phone</dt><dd className="row" style={{ gap: 6 }}><span className="num">{phoneFmt(c.phone) || '—'}</span>{c.phone && <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => copy(phoneFmt(c.phone))} aria-label="Copy phone"><Icon name="copy" size={13} /></button>}</dd>
            <dt>Email</dt><dd className="row" style={{ gap: 6 }}><span className="ellipsis">{c.email || '—'}</span>{c.email && <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => copy(c.email)} aria-label="Copy email"><Icon name="copy" size={13} /></button>}</dd>
            <dt>Source</dt><dd>{c.source}</dd>
            <dt>Added</dt><dd>{shortDate(c.created)} · {ago(c.created)}</dd>
            <dt>Last touch</dt><dd className={c.lastContact && daysSince(c.lastContact) >= 30 ? '' : ''}>{c.lastContact ? ago(c.lastContact) : <span style={{ color: 'var(--bad)' }}>Not contacted yet</span>}</dd>
            {c.company && <><dt>Company</dt><dd>{c.company}</dd></>}
            <dt>Tags</dt><dd className="chips">{c.tags.length ? c.tags.map((t) => <span className="tag" key={t}>{t}</span>) : <span className="dim">None</span>}</dd>
          </dl>
        </div>

        <div className="panel">
          <div className="panel-h"><h2>Deals</h2><div className="end"><button className="btn sm" onClick={() => open({ kind: 'deal', contactId: c.id })}><Icon name="plus" size={14} />Add deal</button></div></div>
          {deals.length ? deals.map((d) => (
            <div key={d.id} className="deal-box" onClick={() => open({ kind: 'deal', deal: d })}>
              <div className="row"><Side side={d.side} /><b className="grow ellipsis">{d.kind} · {d.area || 'No area set'}</b><StagePill stage={d.stage} /></div>
              <div className="stage-track">{RES_STAGES.map((st, i) => <i key={st} className={i <= RES_STAGES.indexOf(d.stage) ? 'on' : ''} />)}</div>
              <div className="row muted" style={{ fontSize: 12.5 }}><span className="num">{moneyFull(d.price)}</span><span className="dim">·</span><span>GCI <span className="num">{money(d.gci)}</span></span><span className="grow" />{d.closeDate && <span>COE {shortDate(d.closeDate)}</span>}</div>
            </div>
          )) : <div className="empty">No deals yet.</div>}
          {c.sides.includes('com') && <div className="deal-box" style={{ cursor: 'default' }}><div className="row muted" style={{ fontSize: 13 }}><Side side="com" />Commercial deals for {c.company || 'this contact'} will show here once Commercial is built.</div></div>}
        </div>

        <div className="panel">
          <div className="panel-h"><h2>Next steps</h2><div className="end"><button className="btn sm" onClick={() => open({ kind: 'task', contactId: c.id })}><Icon name="plus" size={14} />Add task</button></div></div>
          {tasks.length ? <div className="list">{tasks.map((t) => <TaskRow key={t.id} t={t} showPerson={false} />)}</div> : <div className="empty" style={{ color: 'var(--warn)' }}>No next step set. Add a task so they don't slip.</div>}
        </div>
      </div>

      <div className="panel">
        <div className="panel-h"><h2>Activity</h2><span className="sub">{acts.length} entries</span></div>
        <div className="composer">
          <div className="seg" role="tablist" aria-label="Activity type">
            {['call', 'text', 'email', 'meeting', 'note'].map((k) => <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{TL_LABEL[k]}</button>)}
          </div>
          <textarea id="activity-body" className="input" placeholder={kind === 'note' ? 'Add a note…' : `What happened on the ${TL_LABEL[kind].toLowerCase()}?`} value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) log(); }} />
          <div className="row"><span className="dim grow" style={{ fontSize: 12 }}>{kind !== 'note' && 'Logging a call, text, email or showing resets “last touch.”'}</span><button className="btn primary" onClick={log} disabled={!body.trim()}>Log {TL_LABEL[kind].toLowerCase()}</button></div>
        </div>
        <div className="timeline">
          {acts.map((a) => (
            <div className="tl" key={a.id}>
              <span className={'tl-ic ' + a.type}><Icon name={TL_ICON[a.type] || 'note'} size={14} /></span>
              <div><div className="tl-meta"><span style={{ color: 'var(--muted)', fontWeight: 500 }}>{TL_LABEL[a.type] || a.type}</span><span>{shortDate(a.at)} · {ago(a.at)}</span></div><div className="tl-body">{a.body}</div></div>
            </div>
          ))}
          {!acts.length && <div className="empty">No activity yet.</div>}
        </div>
      </div>
    </div>
  );
}

/* ---------- Pipeline ---------- */
function Pipeline() {
  const { s, dispatch, open, toast } = useApp();
  const [kind, setKind] = useState('All');
  const [dragId, setDragId] = useState(null);
  const [over, setOver] = useState(null);
  const deals = s.deals.filter((d) => d.side === 'res' && (kind === 'All' || d.kind === kind));
  const sum = (a, k) => a.reduce((t, d) => t + (Number(d[k]) || 0), 0);
  const openDeals = deals.filter((d) => OPEN.includes(d.stage));
  const drop = (stage) => {
    const d = s.deals.find((x) => x.id === dragId);
    if (d && d.stage !== stage) { dispatch({ type: 'deal/update', id: d.id, patch: { stage } }); toast(`Moved to ${stage}`); }
    setDragId(null); setOver(null);
  };
  return (
    <>
      <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div className="chips">{['All', 'Buyer', 'Seller'].map((k) => <button key={k} className={'chip' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}>{k === 'All' ? 'All deals' : k + 's'}<span className="n">{s.deals.filter((d) => d.side === 'res' && (k === 'All' || d.kind === k)).length}</span></button>)}</div>
        <span className="grow" />
        <span className="muted" style={{ fontSize: 13 }}>Open: <b className="num" style={{ color: 'var(--fg)' }}>{money(sum(openDeals, 'price'))}</b> volume · <b className="num" style={{ color: 'var(--fg)' }}>{money(sum(openDeals, 'gci'))}</b> est. GCI</span>
        <button className="btn" onClick={() => open({ kind: 'deal' })}><Icon name="plus" />Add deal</button>
      </div>
      <div className="board">
        {RES_STAGES.map((st) => {
          const col = deals.filter((d) => d.stage === st).sort((a, b) => b.stageSince.localeCompare(a.stageSince));
          return (
            <section key={st} className={'column' + (over === st ? ' over' : '')} aria-label={st}
              onDragOver={(e) => { e.preventDefault(); setOver(st); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }} onDrop={(e) => { e.preventDefault(); drop(st); }}>
              <div className="col-h">
                <div className="t">{st}<span className="n">{col.length}</span></div>
                <div className="m"><span className="num">{money(sum(col, 'price'))}</span><span className="dim">{STAGE_HINT[st]}</span></div>
              </div>
              <div className="col-body">
                {col.map((d) => {
                  const c = s.contacts.find((x) => x.id === d.contactId); const t = c && openTasks(s, c.id)[0]; const days = -dayDiff(d.stageSince);
                  return (
                    <article key={d.id} className={'card' + (dragId === d.id ? ' dragging' : '')} draggable onDragStart={(e) => { setDragId(d.id); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', d.id); } catch (er) {} }} onDragEnd={() => { setDragId(null); setOver(null); }} onClick={() => open({ kind: 'deal', deal: d })}>
                      <div className="row" style={{ gap: 8 }}><span className="nm grow ellipsis">{c ? fullName(c) : 'Unknown'}</span><span className="pill">{d.kind}</span></div>
                      <div className="ad ellipsis">{d.area || 'No area set'}</div>
                      <div className="ft"><span className="num">{money(d.price)}</span>{d.stage === 'Under Contract' && d.closeDate ? <span className="when today">COE {shortDate(d.closeDate)}</span> : <span className="dim">{days <= 0 ? 'Moved today' : days + 'd in stage'}</span>}</div>
                      {d.stage !== 'Closed' && <div className="ft" style={{ borderTop: '1px solid var(--line)', paddingTop: 6 }}>{t ? <span className={'when' + (dayDiff(t.due) < 0 ? ' late' : dayDiff(t.due) === 0 ? ' today' : '')}>{t.type} · {due(t.due)}</span> : <span className="when" style={{ color: 'var(--warn)' }}>No next step</span>}</div>}
                    </article>
                  );
                })}
                {!col.length && <div className="empty" style={{ padding: 16, fontSize: 12.5 }}>Drag a deal here</div>}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}

/* ---------- Tasks ---------- */
function Tasks() {
  const { s, open } = useApp();
  const [view, setView] = useState('open');
  const [type, setType] = useState('All');
  const all = s.tasks.filter((t) => (view === 'open' ? !t.done : t.done) && (type === 'All' || t.type === type));
  const groups = view === 'open'
    ? [['Overdue', (t) => dayDiff(t.due) < 0], ['Today', (t) => dayDiff(t.due) === 0], ['Tomorrow', (t) => dayDiff(t.due) === 1], ['Next 7 days', (t) => dayDiff(t.due) > 1 && dayDiff(t.due) <= 7], ['Later', (t) => dayDiff(t.due) > 7]]
    : [['Completed', () => true]];
  return (
    <>
      <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div className="seg"><button className={view === 'open' ? 'on' : ''} onClick={() => setView('open')}>Open</button><button className={view === 'done' ? 'on' : ''} onClick={() => setView('done')}>Done</button></div>
        <div className="chips">{['All', ...TASK_TYPES].map((k) => <button key={k} className={'chip' + (type === k ? ' on' : '')} onClick={() => setType(k)}>{k}</button>)}</div>
        <span className="grow" />
        <button className="btn" onClick={() => open({ kind: 'task' })}><Icon name="plus" />Add task</button>
      </div>
      {groups.map(([label, f]) => {
        const ts = all.filter(f).sort((a, b) => (view === 'open' ? a.due.localeCompare(b.due) : (b.doneAt || '').localeCompare(a.doneAt || '')));
        if (!ts.length) return null;
        return (
          <div className="panel" key={label}>
            <div className="panel-h"><h2 style={label === 'Overdue' ? { color: 'var(--bad)' } : null}>{label}</h2><span className="sub">{ts.length}</span></div>
            <div className="list">{ts.map((t) => <TaskRow key={t.id} t={t} />)}</div>
          </div>
        );
      })}
      {!all.length && <div className="panel empty">{view === 'open' ? 'No open tasks.' : 'Nothing completed yet.'}</div>}
    </>
  );
}

/* ---------- Commercial (next phase) ---------- */
function Commercial() {
  const { s } = useApp();
  const both = s.contacts.filter((c) => c.sides.includes('com'));
  return (
    <div className="panel coming">
      <span className="pill blue" style={{ alignSelf: 'flex-start' }}>Next phase</span>
      <h2>Commercial is built next</h2>
      <p className="muted" style={{ margin: 0 }}>It will share the same People list, so anyone who is both a residential and commercial client shows up once, with both sides on their record.</p>
      <ul>
        <li>Pipeline: Prospect → Touring → LOI → Lease / PSA → Closed</li>
        <li>Companies with multiple contacts</li>
        <li>Properties and suites with SF, rate and use type (MOB, office, industrial, land)</li>
        <li>Lease expiration tracker with one-click renewal outreach</li>
      </ul>
      {both.length > 0 && <div className="muted">Already tagged commercial: {both.map((c, i) => <span key={c.id}>{i ? ', ' : ''}<a href={'#person-' + c.id}>{fullName(c)}</a></span>)}</div>}
    </div>
  );
}

/* ---------- Modals ---------- */
function PersonModal({ edit, onClose }) {
  const { dispatch, toast } = useApp();
  const [f, setF] = useState(() => edit
    ? { first: edit.first, last: edit.last, phone: edit.phone, email: edit.email, source: edit.source, tags: edit.tags.join(', '), com: edit.sides.includes('com') }
    : { first: '', last: '', phone: '', email: '', source: 'Website', tags: '', kind: 'Buyer', stage: 'Lead', price: '', area: '', note: '', com: false });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const ok = f.first.trim() && (f.phone.trim() || f.email.trim());
  const save = () => {
    if (!ok) return;
    const tags = f.tags.split(',').map((t) => t.trim()).filter(Boolean);
    const sides = ['res', ...(f.com ? ['com'] : [])];
    const base = { first: f.first.trim(), last: f.last.trim(), phone: f.phone.replace(/\D/g, ''), email: f.email.trim(), source: f.source, tags, sides };
    if (edit) { dispatch({ type: 'contact/update', id: edit.id, patch: base }); toast('Saved'); onClose(); return; }
    const contact = { id: uid('c'), ...base, created: iso(Date.now()), lastContact: null, owner: 'u1' };
    const price = Number(String(f.price).replace(/[^\d.]/g, '')) || null;
    dispatch({ type: 'contact/add', contact, deal: { id: uid('d'), side: 'res', contactId: contact.id, kind: f.kind, stage: f.stage, price, area: f.area.trim(), gci: price ? Math.round(price * 0.025) : null, stageSince: iso(Date.now()), created: iso(Date.now()) } });
    if (f.note.trim()) dispatch({ type: 'activity/add', activity: act(contact.id, 'note', f.note.trim()) });
    dispatch({ type: 'task/add', task: { id: uid('t'), title: 'First call — new ' + f.source + ' lead', type: 'Call', due: iso(Date.now()), contactId: contact.id, done: false, owner: 'u1' } });
    toast('Added — first call task created'); onClose(); go('person-' + contact.id);
  };
  return (
    <Modal title={edit ? 'Edit person' : 'New person'} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={!ok}>{edit ? 'Save' : 'Add person'}</button></>}>
      <form className="modal-b" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="First name"><input id="p-first" className="input" value={f.first} onChange={set('first')} autoFocus /></Field>
        <Field label="Last name"><input id="p-last" className="input" value={f.last} onChange={set('last')} /></Field>
        <Field label="Phone"><input id="p-phone" className="input" inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email"><input id="p-email" className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Source"><select id="p-source" className="input" value={f.source} onChange={set('source')}>{SOURCES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Tags (comma separated)"><input id="p-tags" className="input" value={f.tags} onChange={set('tags')} placeholder="Pre-approved, VA loan" /></Field>
        {!edit && <>
          <Field label="Looking to"><select id="p-kind" className="input" value={f.kind} onChange={set('kind')}><option>Buyer</option><option>Seller</option></select></Field>
          <Field label="Stage"><select id="p-stage" className="input" value={f.stage} onChange={set('stage')}>{RES_STAGES.slice(0, 4).map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label={f.kind === 'Seller' ? 'Est. list price' : 'Target price'}><input id="p-price" className="input" inputMode="numeric" value={f.price} onChange={set('price')} placeholder="450000" /></Field>
          <Field label={f.kind === 'Seller' ? 'Property address' : 'Area / criteria'}><input id="p-area" className="input" value={f.area} onChange={set('area')} placeholder={f.kind === 'Seller' ? '1234 E Main St' : 'Chandler · 4 bd'} /></Field>
          <Field label="Note" full><textarea id="p-note" className="input" value={f.note} onChange={set('note')} placeholder="How they found you, timeline, motivation…" /></Field>
        </>}
        <label className="full row" style={{ gap: 8, color: 'var(--muted)' }}><input id="p-com" type="checkbox" checked={f.com} onChange={set('com')} />Also a commercial client</label>
        {!ok && <div className="full dim" style={{ fontSize: 12.5 }}>Add a first name and a phone or email.</div>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function DealModal({ deal, contactId, onClose }) {
  const { s, dispatch, toast } = useApp();
  const [f, setF] = useState(() => deal
    ? { ...deal, price: deal.price ?? '', gci: deal.gci ?? '', closeDate: deal.closeDate ? dateInput(deal.closeDate) : '' }
    : { contactId: contactId || s.contacts[0]?.id || '', kind: 'Buyer', stage: 'Lead', price: '', area: '', gci: '', closeDate: '' });
  const [confirmDel, setConfirmDel] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const c = s.contacts.find((x) => x.id === f.contactId);
  const save = () => {
    const price = Number(String(f.price).replace(/[^\d.]/g, '')) || null;
    const gci = f.gci === '' ? (price ? Math.round(price * 0.025) : null) : Number(String(f.gci).replace(/[^\d.]/g, '')) || null;
    const patch = { kind: f.kind, stage: f.stage, price, area: f.area, gci, closeDate: f.closeDate ? fromDateInput(f.closeDate) : null };
    if (deal) dispatch({ type: 'deal/update', id: deal.id, patch });
    else dispatch({ type: 'deal/add', deal: { id: uid('d'), side: 'res', contactId: f.contactId, ...patch, stageSince: iso(Date.now()), created: iso(Date.now()) } });
    toast(deal ? 'Deal saved' : 'Deal added'); onClose();
  };
  return (
    <Modal title={deal ? `${c ? fullName(c) : ''} — ${deal.kind}` : 'New residential deal'} onClose={onClose}
      footer={<>
        {deal && (confirmDel
          ? <span className="left row"><button className="btn sm danger" onClick={() => { dispatch({ type: 'deal/delete', id: deal.id }); toast('Deal deleted'); onClose(); }}>Delete deal</button><button className="btn sm ghost" onClick={() => setConfirmDel(false)}>Keep</button></span>
          : <button className="btn ghost left" onClick={() => setConfirmDel(true)} aria-label="Delete deal"><Icon name="trash" /></button>)}
        {deal && c && <a className="btn ghost" href={'#person-' + c.id} onClick={onClose}>Open person</a>}
        <button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={!f.contactId}>Save</button>
      </>}>
      <form className="modal-b" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {!deal && <Field label="Person" full><select id="d-contact" className="input" value={f.contactId} onChange={set('contactId')}>{[...s.contacts].sort((a, b) => fullName(a).localeCompare(fullName(b))).map((x) => <option key={x.id} value={x.id}>{fullName(x)}</option>)}</select></Field>}
        <Field label="Type"><select id="d-kind" className="input" value={f.kind} onChange={set('kind')}><option>Buyer</option><option>Seller</option></select></Field>
        <Field label="Stage"><select id="d-stage" className="input" value={f.stage} onChange={set('stage')}>{RES_STAGES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label={f.kind === 'Seller' ? 'Address' : 'Area / address'} full><input id="d-area" className="input" value={f.area} onChange={set('area')} /></Field>
        <Field label="Price"><input id="d-price" className="input" inputMode="numeric" value={f.price} onChange={set('price')} placeholder="450000" /></Field>
        <Field label="Est. GCI (blank = 2.5%)"><input id="d-gci" className="input" inputMode="numeric" value={f.gci} onChange={set('gci')} /></Field>
        {['Under Contract', 'Closed'].includes(f.stage) && <Field label={f.stage === 'Closed' ? 'Closed on' : 'COE date'}><input id="d-close" className="input" type="date" value={f.closeDate} onChange={set('closeDate')} /></Field>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function TaskModal({ task, contactId, onClose }) {
  const { s, dispatch, toast } = useApp();
  const [f, setF] = useState(() => task ? { ...task, due: dateInput(task.due) } : { title: '', type: 'Call', due: dateInput(daysFrom(0)), contactId: contactId || '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = () => {
    if (!f.title.trim()) return;
    const data = { title: f.title.trim(), type: f.type, due: fromDateInput(f.due), contactId: f.contactId || null };
    if (task) dispatch({ type: 'task/delete', id: task.id });
    dispatch({ type: 'task/add', task: { id: task ? task.id : uid('t'), done: task ? task.done : false, owner: 'u1', ...data } });
    toast(task ? 'Task saved' : 'Task added'); onClose();
  };
  const quick = [['Today', 0], ['Tomorrow', 1], ['3 days', 3], ['1 week', 7]];
  return (
    <Modal title={task ? 'Edit task' : 'New task'} onClose={onClose}
      footer={<>{task && <button className="btn ghost left danger" onClick={() => { dispatch({ type: 'task/delete', id: task.id }); toast('Task deleted'); onClose(); }}><Icon name="trash" />Delete</button>}<button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={!f.title.trim()}>Save</button></>}>
      <form className="modal-b" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="What needs to happen" full><input id="t-title" className="input" value={f.title} onChange={set('title')} autoFocus placeholder="Call about pre-approval" /></Field>
        <Field label="Type"><select id="t-type" className="input" value={f.type} onChange={set('type')}>{TASK_TYPES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Due"><input id="t-due" className="input" type="date" value={f.due} onChange={set('due')} /></Field>
        <div className="full chips">{quick.map(([l, n]) => <button type="button" key={l} className={'chip' + (f.due === dateInput(daysFrom(n)) ? ' on' : '')} onClick={() => setF({ ...f, due: dateInput(daysFrom(n)) })}>{l}</button>)}</div>
        <Field label="Person" full><select id="t-contact" className="input" value={f.contactId || ''} onChange={set('contactId')}><option value="">No one</option>{[...s.contacts].sort((a, b) => fullName(a).localeCompare(fullName(b))).map((x) => <option key={x.id} value={x.id}>{fullName(x)}</option>)}</select></Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
