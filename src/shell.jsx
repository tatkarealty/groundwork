import { reducer, loadState, saveState, clearSaved } from './store.js';
import { useSync } from './sync.js';
import { Ctx, useApp, go, canReview, reviewQueue } from './ctx.js';
import { Icon, Logo, Avatar, StagePill } from './ui.jsx';
import { fullName, phoneFmt, primaryPhone, primaryEmail, dayDiff } from './lib.js';
import { Dashboard } from './dashboard.jsx';
import { People, CallMode } from './people.jsx';
import { Person } from './person.jsx';
import { Inbox } from './inbox.jsx';
import { Tasks, Calendar } from './tasks.jsx';
import { Deals } from './deals.jsx';
import { Transactions, TxModal } from './tx.jsx';
import { TxPage } from './tx2.jsx';
import { SendForSignature } from './sendflow.jsx';
import { Signatures as SignaturesPage, sigCount } from './signatures.jsx';
import { Reporting } from './reports.jsx';
import { EmailSettings, BlastModal } from './email.jsx';
import { Admin } from './admin.jsx';
import { PersonModal, DealModal, TaskModal, ApptModal } from './modals.jsx';
import { Platform } from './platform.jsx';
import { Capture } from './capture.jsx';
import { AccountMenu, PasswordModal, useAccount } from './account.jsx';
import { MobileShell, useMobile, setFullSite, MOBILE_TITLES } from './mobile.jsx';

const { useState, useEffect, useReducer, useMemo } = React;

function useHash() {
  const read = () => (location.hash || '#people').slice(1);
  const [h, setH] = useState(read);
  useEffect(() => { const f = () => setH(read()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return h;
}

export function App() {
  const [s, dispatch] = useReducer(reducer, null, loadState);
  const [modal, setModal] = useState(null);
  const [toastMsg, setToast] = useState(null);
  const route = useHash();
  const mobile = useMobile();
  const auth = useAccount();
  const account = auth.account;
  const sync = useSync(s, dispatch, auth);
  // Browser storage is only for the offline preview; on the live site the database is the copy.
  useEffect(() => { if (sync.mode === 'local') saveState(s); }, [s, sync.mode]);
  useEffect(() => { if (sync.mode === 'synced') clearSaved(); }, [sync.mode]);
  useEffect(() => { window.scrollTo(0, 0); }, [mobile ? route : route.split('-')[0]]);
  useEffect(() => { document.documentElement.classList.toggle('m-on', mobile); }, [mobile]);
  useEffect(() => { if (!toastMsg) return; const t = setTimeout(() => setToast(null), 2400); return () => clearTimeout(t); }, [toastMsg]);

  const sides = account?.sides || ['res', 'com'];
  const canRes = sides.includes('res'), canCom = sides.includes('com');
  const isOwner = !account || account.role === 'owner';
  const isAdmin = isOwner || account?.role === 'lead';
  const ctx = { s, dispatch, open: setModal, toast: setToast, account, sync, sides };
  const [base, arg] = route.includes('-') ? [route.slice(0, route.indexOf('-')), route.slice(route.indexOf('-') + 1)] : [route, null];

  let screen;
  if (base === 'person') { const c = s.contacts.find((x) => x.id === arg); screen = c ? <Person key={c.id} c={c} /> : <div className="panel empty">This person no longer exists.</div>; }
  else if (base === 'dashboard') screen = <Dashboard />;
  else if (base === 'inbox') screen = <Inbox sel={arg} />;
  else if (base === 'tasks') screen = <Tasks />;
  else if (base === 'calendar') screen = <Calendar />;
  else if (base === 'capture') screen = <Capture />;
  else if (base === 'deals') screen = canRes ? <Deals /> : <NoAccess />;
  else if (base === 'transactions') screen = <Transactions tab={arg} />;
  else if (base === 'signatures') screen = <SignaturesPage tab={arg} />;
  else if (base === 'tx') { const t = (s.transactions || []).find((x) => x.id === arg); screen = t ? <TxPage key={t.id} tx={t} /> : <div className="panel empty">This transaction isn't available.</div>; }
  else if (base === 'reporting') screen = <Reporting />;
  else if (base === 'email') screen = <EmailSettings arg={arg} />;
  else if (base === 'platform') screen = <Platform />;
  else if (base === 'admin') screen = isAdmin ? <Admin tab={arg} /> : <NoAccess />;
  else if (base === 'commercial') screen = <Commercial />;
  else screen = <People />;

  // Three workspaces share one top bar: the CRM, Transactions and Signatures.
  const space = base === 'transactions' || base === 'tx' ? 'tx' : base === 'signatures' ? 'sign' : 'crm';
  const navKey = base === 'person' ? 'people' : base === 'tx' ? 'transactions-open' : base === 'transactions' ? 'transactions-' + (arg === 'review' || arg === 'closed' ? arg : 'open') : base === 'signatures' ? (arg ? 'signatures-manage' : 'signatures') : base;
  rememberRoute(space);
  const unread = s.contacts.filter((c) => c.unread).length;
  const reviewCount = canReview(account) ? reviewQueue(s, account, sync.meta?.external).length : (s.docs || []).filter((d) => d.status === 'rejected').length;
  const dueCount = s.tasks.filter((t) => !t.done && t.agentId === s.me && dayDiff(t.due) <= 0).length;
  const toFile = sigCount(s, account, 'tofile');
  const sigAction = sigCount(s, account, 'action');
  const N = ({ id, label, icon, badge }) => (
    <a href={'#' + id} className={navKey === id ? 'on' : ''}><Icon name={icon} />{label}{badge ? <span className="badge">{badge}</span> : null}</a>
  );
  const me = s.users.find((u) => u.id === s.me);
  const modals = (<>
      {modal?.kind === 'person' && <PersonModal edit={modal.contact} onClose={() => setModal(null)} />}
      {(modal?.kind === 'esign' || modal?.kind === 'esign-new') && (() => {
        const from = modal.envId ? (s.envelopes || []).find((x) => x.id === modal.envId) : null;
        if (modal.envId && !from) return null;
        return <SendForSignature txId={modal.txId} docId={modal.docId} draft={modal.draft} from={from} contactId={modal.contactId} fileTo={modal.fileTo} onClose={() => setModal(null)} />;
      })()}
      {modal?.kind === 'tx' && <TxModal deal={modal.deal} contactId={modal.contactId} onClose={() => setModal(null)} />}
      {modal?.kind === 'deal' && <DealModal deal={modal.deal} contactId={modal.contactId} pipeline={modal.pipeline} onClose={() => setModal(null)} />}
      {modal?.kind === 'task' && <TaskModal task={modal.task} contactId={modal.contactId} onClose={() => setModal(null)} />}
      {modal?.kind === 'appt' && <ApptModal appt={modal.appt} contactId={modal.contactId} date={modal.date} onClose={() => setModal(null)} />}
      {modal?.kind === 'password' && <PasswordModal onClose={() => setModal(null)} />}
      {modal?.kind === 'call' && <CallMode ids={modal.ids} onClose={() => setModal(null)} />}
      {modal?.kind === 'blast' && <BlastModal ids={modal.ids} onClose={() => setModal(null)} />}
  </>);
  if (mobile) return (
    <Ctx.Provider value={ctx}>
      <MobileShell base={base} arg={arg} desktopScreen={screen} title={MOBILE_TITLES[base] || 'Groundwork'} />
      {modals}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </Ctx.Provider>
  );
  return (
    <Ctx.Provider value={ctx}>
      <header className="top">
        <AppSwitcher space={space} badges={{ tx: reviewCount, sign: sigAction + toFile }} />
        {space === 'crm' && (
          <div className="side-switch" role="tablist" aria-label="Section">
            {canRes && <a href="#people" className={navKey !== 'commercial' ? 'on' : ''}>Residential</a>}
            {canCom && <a href="#commercial" className={navKey === 'commercial' || !canRes ? 'on' : ''}>Commercial</a>}
          </div>
        )}
        <nav className="topnav" aria-label="Main">
          {space === 'crm' && <>
            <N id="dashboard" label="Dashboard" icon="dash" />
            <N id="people" label="People" icon="people" />
            <N id="inbox" label="Inbox" icon="inbox" badge={unread} />
            <N id="tasks" label="Tasks" icon="tasks" badge={dueCount} />
            <N id="calendar" label="Calendar" icon="cal" />
            <N id="capture" label="Lead pages" icon="link" />
            {canRes && <N id="deals" label="Deals" icon="board" />}
            <N id="reporting" label="Reporting" icon="chart" />
            {isAdmin && <N id="admin" label={isOwner ? 'Admin' : 'My team'} icon="gear" />}
          </>}
          {space === 'tx' && <>
            <N id="transactions-open" label="Open files" icon="folder" />
            {canReview(account) ? <N id="transactions-review" label="Review queue" icon="check" badge={reviewCount} /> : null}
            <N id="transactions-closed" label="Closed & cancelled" icon="list" />
          </>}
          {space === 'sign' && <>
            <N id="signatures" label="Overview" icon="home" />
            <a href={'#signatures-' + (sigAction ? 'action' : lastFolder())} className={navKey === 'signatures-manage' ? 'on' : ''} id="nav-manage"><Icon name="list" />Manage{sigAction + toFile ? <span className="badge">{sigAction + toFile}</span> : null}</a>
          </>}
        </nav>
        <div className="top-end">
          <SaveStatus sync={sync} />
          <Search />
          {space === 'crm' && <button className="btn primary" onClick={() => setModal({ kind: 'person' })} aria-label="Add person"><Icon name="plus" /><span className="add-label">Add Person</span></button>}
          {space === 'tx' && <button className="btn primary" id="top-new-tx" onClick={() => setModal({ kind: 'tx' })} aria-label="New transaction"><Icon name="plus" /><span className="add-label">New transaction</span></button>}
          {space === 'sign' && <button className="btn primary" id="top-new-sign" onClick={() => setModal({ kind: 'esign-new' })} aria-label="New signing request"><Icon name="plus" /><span className="add-label">New request</span></button>}
          {account ? <AccountMenu account={account} /> : <span className="me-av" title={me?.name}><Avatar c={me} sm /></span>}
        </div>
      </header>
      <main className={'page' + (base === 'people' ? ' bleed' : '')}>
        {sync.mode === 'local' && s.sample && <SampleBanner />}
        <DbBanner sync={sync} />
        {['local', 'synced', 'empty'].includes(sync.mode) ? screen : sync.mode === 'error' ? null : <div className="loading-screen">Loading your data…</div>}
      </main>
      {modals}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
      <PhoneLayoutButton />
    </Ctx.Provider>
  );
}

// On a phone where someone switched to the full layout, a way back.
function PhoneLayoutButton() {
  const [show, setShow] = useState(false);
  useEffect(() => { const q = matchMedia('(max-width: 700px)'); const f = () => setShow(q.matches); f(); q.addEventListener?.('change', f); return () => q.removeEventListener?.('change', f); }, []);
  return show ? <button className="m-back-phone" onClick={() => setFullSite(false)}>Phone layout</button> : null;
}

// Remember where you were in each workspace, so switching back lands in the same place.
const lastRoute = (() => { try { return JSON.parse(sessionStorage.getItem('gw-last-route') || '{}'); } catch { return {}; } })();
function rememberRoute(space) {
  const h = location.hash.slice(1);
  if (!h || lastRoute[space] === h) return;
  lastRoute[space] = h;
  try { sessionStorage.setItem('gw-last-route', JSON.stringify(lastRoute)); } catch { /* private mode */ }
}
const lastFolder = () => { try { return sessionStorage.getItem('gw-sig-folder') || 'all'; } catch { return 'all'; } };
const SPACES = [
  { key: 'crm', label: 'CRM', icon: 'people', home: 'dashboard', desc: 'People, inbox, tasks, deals and reporting' },
  { key: 'tx', label: 'Transactions', icon: 'folder', home: 'transactions-open', desc: 'Transaction files, checklists and broker review' },
  { key: 'sign', label: 'Signings', icon: 'edit', home: 'signatures', desc: 'Send PDFs for e-signature and track them' },
];
function AppSwitcher({ space, badges }) {
  const [open, setOpen] = useState(false);
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!open) return;
    const f = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const k = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', f); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', f); document.removeEventListener('keydown', k); };
  }, [open]);
  const cur = SPACES.find((x) => x.key === space);
  const anyBadge = SPACES.some((x) => x.key !== space && badges[x.key]);
  return (
    <div className="app-switch" ref={ref}>
      <button className="brand" id="app-switch" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} title="Switch between CRM, Transactions and Signings">
        <Logo /><span className="brand-word">Groundwork</span><span className="space-name">{cur.label}</span><Icon name="down" size={14} />{anyBadge && !open && <span className="dot-badge" />}
      </button>
      {open && (
        <div className="app-menu" role="menu">
          {SPACES.map((x) => (
            <a key={x.key} role="menuitem" href={'#' + (lastRoute[x.key] || x.home)} className={'app-item' + (x.key === space ? ' on' : '')} onClick={() => setOpen(false)} id={'space-' + x.key}>
              <span className="app-ic"><Icon name={x.icon} size={18} /></span>
              <span className="grow"><b>{x.label}</b><span className="dim">{x.desc}</span></span>
              {badges[x.key] ? <span className="badge">{badges[x.key]}</span> : x.key === space ? <Icon name="check" size={15} /> : null}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function NoAccess() {
  return <div className="panel empty">You don't have access to this page. Ask your broker if you need it.</div>;
}

function SaveStatus({ sync }) {
  if (sync.mode !== 'synced') return null;
  const label = { saved: 'Saved', saving: 'Saving…', error: 'Not saved — retrying' }[sync.status];
  return <span className={'save-status ' + sync.status} role="status"><span className="dot" />{label}</span>;
}

function DbBanner({ sync }) {
  const { s } = useApp();
  const [confirm, setConfirm] = useState(false);
  if (sync.mode === 'error') return <div className="banner bad-banner"><span className="grow"><b>Can't reach the database.</b> {sync.error}</span><button className="btn sm" onClick={sync.retry}>Try again</button></div>;
  if (sync.mode !== 'empty') return null;
  const n = s.contacts.length;
  return (
    <div className="banner">
      <span className="grow"><b>The shared database is empty.</b> {s.sample ? 'This browser only has the made-up sample data.' : `This browser has ${n} ${n === 1 ? 'person' : 'people'} saved.`} Choose what to start with — after this, everyone who signs in sees the same data.</span>
      {confirm
        ? <><span className="muted">Upload {s.sample ? 'the sample data' : n + ' people'} for everyone?</span><button className="btn sm primary" onClick={() => sync.seedDb(true)}>Yes, upload</button><button className="btn sm ghost" onClick={() => setConfirm(false)}>Cancel</button></>
        : <><button className="btn sm primary" onClick={() => sync.seedDb(false)}>Start empty</button><button className="btn sm" onClick={() => setConfirm(true)}>Upload this browser's data</button></>}
    </div>
  );
}

function SampleBanner() {
  const { dispatch, toast } = useApp();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="banner">
      <span className="grow"><b>Sample data.</b> These people and deals are made up so you can try everything. Changes save in this browser only.</span>
      {confirm
        ? <><span className="muted">Delete the sample data?</span><button className="btn sm danger" onClick={() => { dispatch({ type: 'clear' }); toast('Sample data cleared'); go('people'); }}>Yes, start empty</button><button className="btn sm ghost" onClick={() => setConfirm(false)}>Cancel</button></>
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
    return s.contacts.filter((c) => fullName(c).toLowerCase().includes(t) || primaryEmail(c).toLowerCase().includes(t) || (digits.length >= 3 && c.phones.some((p) => p.v.includes(digits))) || c.tags.some((g) => g.toLowerCase().includes(t)) || (c.address || '').toLowerCase().includes(t)).slice(0, 8);
  }, [q, s.contacts]);
  const pick = (c) => { setQ(''); go('person-' + c.id); };
  return (
    <div className="search">
      <Icon name="search" />
      <input id="global-search" className="input" placeholder="Search people" value={q} onChange={(e) => { setQ(e.target.value); setHl(0); }} aria-label="Search people"
        onKeyDown={(e) => { if (e.key === 'ArrowDown') setHl((h) => Math.min(h + 1, res.length - 1)); if (e.key === 'ArrowUp') setHl((h) => Math.max(h - 1, 0)); if (e.key === 'Enter' && res[hl]) pick(res[hl]); if (e.key === 'Escape') setQ(''); }} />
      {q && (
        <div className="results">
          {res.length ? res.map((c, i) => (
            <button key={c.id} className={i === hl ? 'hl' : ''} onMouseDown={(e) => { e.preventDefault(); pick(c); }}>
              <Avatar c={c} sm /><span className="grow"><span className="ellipsis" style={{ display: 'block' }}>{fullName(c)}</span><span className="dim" style={{ fontSize: 12 }}>{phoneFmt(primaryPhone(c))}</span></span>
              <StagePill stage={c.stage} />
            </button>
          )) : <div className="empty" style={{ padding: 12 }}>No one matches “{q}”.</div>}
        </div>
      )}
    </div>
  );
}

function Commercial() {
  const { s } = useApp();
  const both = s.contacts.filter((c) => c.sides.includes('com'));
  return (
    <div className="panel coming">
      <span className="pill blue" style={{ alignSelf: 'flex-start' }}>Next phase</span>
      <h2>Commercial is built next</h2>
      <p className="muted" style={{ margin: 0 }}>It shares the same People database, so anyone who is both a residential and commercial client has one record with both sides on it.</p>
      <ul>
        <li>Pipeline: Prospect → Touring → LOI → Lease / PSA → Closed</li>
        <li>Companies with multiple contacts</li>
        <li>Properties and suites with SF, rate and use type (MOB, office, industrial, land)</li>
        <li>Lease expiration tracker with one-click renewal outreach</li>
      </ul>
      {both.length > 0 && <div className="muted">Already marked commercial: {both.map((c, i) => <span key={c.id}>{i ? ', ' : ''}<a href={'#person-' + c.id}>{fullName(c)}</a></span>)}</div>}
    </div>
  );
}
