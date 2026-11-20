// Signings: an overview, a "Manage" list with folders (like DocuSign), and a detail page for each request.
import { useApp, go, contactOf } from './ctx.js';
import { Icon, Menu } from './ui.jsx';
import { fullName, stamp, shortDate, dayDiff } from './lib.js';
import { ENV_STATUS, SIGNER_STATUS, SIGNER_COLORS } from './esigndata.js';
import { FileToPicker, VerifyPdf, esignApi, copy } from './esign.jsx';

const { useState, useRef } = React;
const low = (v) => String(v || '').toLowerCase();

// Is it my turn to sign this one?
export const needsMe = (e, email) => e.status === 'sent' && e.signers.some((x) => low(x.email) === low(email) && (x.status === 'sent' || x.status === 'viewed'));
export const SIG_FOLDERS = [
  ['action', 'Action required', 'edit', (e, me) => needsMe(e, me)],
  ['waiting', 'Waiting for others', 'clock', (e, me) => (e.status === 'sent' || e.status === 'finalizing') && !needsMe(e, me)],
  ['tofile', 'Needs filing', 'folder', (e) => e.status === 'completed' && !e.docId && !e.noFile],
  ['completed', 'Completed', 'check', (e) => e.status === 'completed'],
  ['closed', 'Voided & declined', 'x', (e) => e.status === 'voided' || e.status === 'declined'],
  ['all', 'All requests', 'list', () => true],
];
export const sigCount = (s, account, key) => { const f = SIG_FOLDERS.find((x) => x[0] === key)[3]; return (s.envelopes || []).filter((e) => f(e, account?.email)).length; };
const lastAt = (e) => e.events?.at(-1)?.at || e.completedAt || e.createdAt;
const turnOf = (e) => Math.min(...e.signers.filter((x) => x.status !== 'signed').map((x) => x.order || 1));
const ENV_ID = /^env[0-9a-f]{12}$/;

// One line describing where a request stands.
function statusOf(e, me) {
  const signed = e.signers.filter((x) => x.status === 'signed').length;
  const of = `${signed} of ${e.signers.length} signed`;
  if (needsMe(e, me)) return { icon: 'edit', tone: 'warn', label: 'Needs your signature', sub: of };
  if (e.status === 'sent') {
    if (signed === e.signers.length) return { icon: 'clock', tone: 'blue', label: 'Signed — finishing up', sub: of };
    const t = turnOf(e);
    const now = e.signers.filter((x) => x.status !== 'signed' && (x.order || 1) === t);
    return { icon: 'clock', tone: 'blue', label: 'Waiting for ' + (now.length > 2 ? `${now.length} people` : now.map((x) => x.name.split(' ')[0]).join(' & ')), sub: of };
  }
  if (e.status === 'finalizing') return { icon: 'clock', tone: 'blue', label: 'Finishing', sub: of };
  if (e.status === 'completed') return { icon: 'check', tone: 'good', label: 'Completed', sub: e.docId ? 'Filed' : 'Not filed yet' };
  if (e.status === 'declined') return { icon: 'x', tone: 'bad', label: 'Declined', sub: e.signers.find((x) => x.status === 'declined')?.name || '' };
  return { icon: 'x', tone: '', label: 'Voided', sub: e.voidReason || '' };
}

// Actions shared by the list and the detail page.
function useEnvActions(e) {
  const { dispatch, toast, account } = useApp();
  const [busy, setBusy] = useState(null);
  const run = async (key, path, body, msg) => {
    setBusy(key);
    try {
      const d = await esignApi(path, body);
      if (d.envelope) dispatch({ type: 'env/merge', envelope: d.envelope });
      if (d.doc) dispatch({ type: 'doc/merge', doc: d.doc });
      if (msg) toast(msg);
      setBusy(null); return d;
    } catch (er) { toast(er.message); setBusy(null); return null; }
  };
  const me = e.signers.find((x) => low(x.email) === low(account?.email));
  // Open my own signing link in a new tab (opened first so the browser doesn't block it).
  const signNow = async () => {
    const w = window.open('', '_blank');
    const d = await run('sign', 'link', { envId: e.id, signerId: me.id });
    if (d?.url) { if (w) w.location = d.url; else location.href = d.url; } else w?.close();
  };
  const remindAll = async () => {
    const t = turnOf(e);
    const list = e.signers.filter((x) => x.status !== 'signed' && x.status !== 'queued' && (x.order || 1) === t && low(x.email) !== low(account?.email));
    if (!list.length) { toast('Nobody else to remind right now'); return; }
    for (const x of list) if (!(await run('remind', 'remind', { envId: e.id, signerId: x.id }))) return;
    toast(list.length === 1 ? `Reminder sent to ${list[0].name}` : `Reminders sent to ${list.length} people`);
  };
  const canEdit = account && (account.role === 'owner' || low(e.createdBy?.email) === low(account.email));
  return { busy, run, signNow, remindAll, me, canEdit };
}

/* ======================= page router ======================= */
export function Signatures({ tab }) {
  if (tab && ENV_ID.test(tab)) return <EnvDetail id={tab} />;
  if (tab && SIG_FOLDERS.some((f) => f[0] === tab)) return <Manage folder={tab} />;
  if (tab === 'manage') return <Manage folder="all" />;
  return <Overview />;
}

/* ======================= overview ======================= */
function Overview() {
  const { s, open, account } = useApp();
  const [drag, setDrag] = useState(false);
  const ref = useRef(null);
  const envs = s.envelopes || [];
  const startWith = (f) => { if (f) open({ kind: 'esign-new', draft: f }); };
  const recent = envs.slice().sort((a, b) => lastAt(b).localeCompare(lastAt(a))).slice(0, 8);
  const done30 = envs.filter((e) => e.status === 'completed' && e.completedAt && dayDiff(e.completedAt) >= -30).length;
  const tiles = [
    ['action', 'Action required', sigCount(s, account, 'action'), 'Waiting on your signature', 'warn'],
    ['waiting', 'Waiting for others', sigCount(s, account, 'waiting'), 'Out for signature', 'blue'],
    ['tofile', 'Needs filing', sigCount(s, account, 'tofile'), 'Signed, not filed yet', ''],
    ['completed', 'Completed', done30, 'In the last 30 days', 'good'],
  ];
  return (
    <div className="sig-page">
      <div className="sg-hero">
        <div className={'sg-start' + (drag ? ' over' : '')} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); startWith(e.dataTransfer.files?.[0]); }}>
          <div className="sg-start-ic"><Icon name="upload" size={26} /></div>
          <div className="grow">
            <h1>Send a document for signature</h1>
            <p className="dim">Drop a PDF here, or start from a document in a transaction file. Signers don’t need an account and can sign from their phone.</p>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn primary" id="sig-new" onClick={() => open({ kind: 'esign-new' })}><Icon name="plus" size={14} />Start</button>
              <button className="btn" onClick={() => ref.current?.click()}><Icon name="upload" size={14} />Upload a PDF</button>
              <input ref={ref} type="file" accept=".pdf,application/pdf" hidden id="sg-file" onChange={(e) => { startWith(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
          </div>
        </div>
        <div className="sg-tiles">
          {tiles.map(([k, label, n, sub, tone]) => (
            <a key={k} href={'#signatures-' + k} className={'sg-tile ' + tone} id={'tile-' + k}>
              <span className="sg-n">{n}</span><b>{label}</b><span className="dim">{sub}</span>
            </a>
          ))}
        </div>
      </div>
      <div className="panel">
        <div className="panel-h"><h2>Recent activity</h2><span className="end"><a className="btn sm ghost" href="#signatures-all">View all</a></span></div>
        {recent.length ? <div className="list">{recent.map((e) => { const st = statusOf(e, account?.email); return (
          <a key={e.id} className="li click sg-recent plain" href={'#signatures-' + e.id}>
            <span className={'sg-ic ' + st.tone}><Icon name={st.icon} size={15} /></span>
            <span className="grow" style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: 'block' }}>{e.name}</b><span className="dim ellipsis" style={{ display: 'block' }}>{e.events?.at(-1)?.text || st.label}</span></span>
            <span className="dim sg-when">{stamp(lastAt(e))}</span>
          </a>); })}</div>
          : <div className="empty big">No signing requests yet. <button className="linkish" onClick={() => open({ kind: 'esign-new' })}>Send your first one</button></div>}
      </div>
    </div>
  );
}

/* ======================= manage (folders + table) ======================= */
function Manage({ folder }) {
  const { s, open, account } = useApp();
  const [q, setQ] = useState('');
  const all = (s.envelopes || []).slice().sort((a, b) => lastAt(b).localeCompare(lastAt(a)));
  const f = SIG_FOLDERS.find((x) => x[0] === folder);
  const needle = q.trim().toLowerCase();
  const match = (e) => {
    if (!needle) return true;
    const c = contactOf(s, e.contactId);
    const tx = (s.transactions || []).find((t) => t.id === e.txId);
    return [e.name, e.fileName, c && fullName(c), tx?.name, ...e.signers.flatMap((x) => [x.name, x.email])].some((v) => low(v).includes(needle));
  };
  const list = all.filter((e) => f[3](e, account?.email)).filter(match);
  try { sessionStorage.setItem('gw-sig-folder', folder); } catch { /* private mode */ }
  return (
    <div className="sig-page sg-manage">
      <aside className="sg-side">
        <button className="btn primary sg-new" id="sig-new" onClick={() => open({ kind: 'esign-new' })}><Icon name="plus" size={14} />New request</button>
        <nav className="sg-folders" aria-label="Folders">
          {SIG_FOLDERS.map(([k, label, icon, test]) => { const n = all.filter((e) => test(e, account?.email)).length; return (
            <a key={k} href={'#signatures-' + k} className={k === folder ? 'on' : ''} id={'folder-' + k}><Icon name={icon} size={15} /><span className="grow">{label}</span>{n > 0 && (k === 'action' || k === 'tofile' || k === 'waiting') ? <span className={'sg-count' + (k === 'action' ? ' hot' : '')}>{n}</span> : null}</a>
          ); })}
        </nav>
        <div className="sg-side-foot"><VerifyPdf /></div>
      </aside>
      <section className="sg-main">
        <div className="sg-head">
          <h1>{f[1]}</h1>
          <span className="dim">{list.length} request{list.length === 1 ? '' : 's'}</span>
          <span className="grow" />
          <div className="sg-search"><Icon name="search" size={14} /><input className="input" placeholder="Search name, signer, client…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search signing requests" /></div>
        </div>
        <div className="panel sg-table">
          <div className="sg-tr sg-th"><span>Name</span><span>Status</span><span>Last change</span><span /></div>
          {list.length ? list.map((e) => <EnvTableRow key={e.id} e={e} />) : (
            <div className="empty big">
              {all.length ? (needle ? 'Nothing matches that search.' : { action: 'Nothing needs your signature.', waiting: 'Nobody is waiting to sign.', tofile: 'Every signed copy has been filed.', completed: 'No completed requests yet.', closed: 'Nothing voided or declined.' }[folder] || 'Nothing here.') : <>No signing requests yet. <button className="linkish" onClick={() => open({ kind: 'esign-new' })}>Send your first one</button></>}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function EnvTableRow({ e }) {
  const { s, account, open } = useApp();
  const st = statusOf(e, account?.email);
  const { busy, run, signNow, remindAll, me, canEdit } = useEnvActions(e);
  const c = e.contactId ? contactOf(s, e.contactId) : null;
  const allSigned = e.signers.every((x) => x.status === 'signed');
  const [filing, setFiling] = useState(false);
  let primary = null;
  if (needsMe(e, account?.email) && me) primary = <button className="btn sm primary" disabled={busy === 'sign'} onClick={signNow}>Sign</button>;
  else if (e.status === 'sent' && allSigned) primary = <button className="btn sm primary" disabled={!!busy} onClick={() => run('fin', 'finalize', { envId: e.id }, 'Signed copy ready')}>Finish</button>;
  else if (e.status === 'sent' && e.emailed) primary = <button className="btn sm" disabled={!!busy} onClick={remindAll}>Remind</button>;
  else if (e.status === 'completed' && !e.docId && !e.noFile) primary = <button className="btn sm primary" onClick={() => setFiling(true)}>File</button>;
  else if (e.status === 'completed') primary = <a className="btn sm" href={`/api/esign/file?envId=${e.id}`} target="_blank" rel="noopener">Download</a>;
  const more = [
    { label: 'View details', onClick: () => go('signatures-' + e.id) },
    ...(e.status === 'completed' && !e.docId ? [e.noFile ? { label: 'Move back to Needs filing', onClick: () => run('nofile', 'no-file', { envId: e.id, value: false }, 'Back in Needs filing') } : { label: 'No filing needed', onClick: () => run('nofile', 'no-file', { envId: e.id, value: true }, 'Marked as not needing a transaction file') }] : []),
    ...(e.status === 'completed' ? [{ label: 'Download signed copy', onClick: () => window.open(`/api/esign/file?envId=${e.id}`, '_blank', 'noopener') }] : []),
    ...(e.status === 'completed' && e.cert ? [{ label: 'Download certificate', onClick: () => window.open(`/api/esign/file?envId=${e.id}&which=certificate`, '_blank', 'noopener') }] : []),
    { label: 'View original', onClick: () => window.open(`/api/esign/file?envId=${e.id}&which=original`, '_blank', 'noopener') },
    ...(e.status === 'sent' && canEdit ? [{ label: 'Correct', onClick: () => open({ kind: 'esign', envId: e.id }) }, { label: 'Void', onClick: () => { go('signatures-' + e.id); setTimeout(() => document.getElementById('env-void')?.click(), 50); } }] : []),
  ];
  return (
    <div className="sg-row">
      <div className="sg-tr" onClick={(ev) => { if (!ev.target.closest('button, a, .menu-wrap')) go('signatures-' + e.id); }}>
        <span className="sg-name">
          <a className="plain" href={'#signatures-' + e.id}><b className="ellipsis">{e.name}</b></a>
          <span className="dim ellipsis">To: {e.signers.map((x) => x.name).join(', ')}{c && !e.signers.some((x) => x.name === fullName(c)) ? ` · ${fullName(c)}` : ''}</span>
        </span>
        <span className="sg-st"><span className={'sg-ic ' + st.tone}><Icon name={st.icon} size={14} /></span><span style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: 'block' }}>{st.label}</b><span className="dim ellipsis" style={{ display: 'block' }}>{st.sub}</span></span></span>
        <span className="sg-when"><span>{shortDate(lastAt(e))}</span><span className="dim">{new Date(lastAt(e)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span></span>
        <span className="sg-acts">{primary}<Menu icon="more" className="icon-btn more-btn" title="More actions" items={more} /></span>
      </div>
      {filing && <div className="sg-filing"><FileToPicker contactId={e.contactId} onCancel={() => setFiling(false)} onPick={async (txId, item) => { if (await run('file', 'file-to', { envId: e.id, txId, item }, 'Filed — it’s waiting in the review queue')) setFiling(false); }} busy={busy === 'file'} /></div>}
    </div>
  );
}

/* ======================= detail ======================= */
function EnvDetail({ id }) {
  const { s, open, toast, account } = useApp();
  const e = (s.envelopes || []).find((x) => x.id === id);
  const back = (() => { try { return sessionStorage.getItem('gw-sig-folder') || 'all'; } catch { return 'all'; } })();
  if (!e) return <div className="sig-page"><a className="sg-back" href={'#signatures-' + back}><Icon name="back" size={14} />Back</a><div className="panel empty big">This signing request isn’t available.</div></div>;
  return <EnvDetailInner key={e.id} e={e} back={back} />;
}
function EnvDetailInner({ e, back }) {
  const { s, open, toast, account } = useApp();
  const { busy, run, signNow, remindAll, me, canEdit } = useEnvActions(e);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [filing, setFiling] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const st = statusOf(e, account?.email);
  const tx = e.txId ? (s.transactions || []).find((t) => t.id === e.txId) : null;
  const target = e.fileTo && !e.docId ? (s.transactions || []).find((t) => t.id === e.fileTo.txId) : null;
  const c = e.contactId ? contactOf(s, e.contactId) : null;
  const allSigned = e.signers.every((x) => x.status === 'signed');
  const signers = e.ordered ? e.signers.slice().sort((a, b) => (a.order || 1) - (b.order || 1)) : e.signers;
  const events = (e.events || []).slice().reverse();
  const linkFor = async (x) => { const d = await run(x.id, 'link', { envId: e.id, signerId: x.id }); if (d?.url) toast((await copy(d.url)) ? 'Signing link copied' : 'Link: ' + d.url); };
  return (
    <div className="sig-page sg-detail">
      <a className="sg-back" href={'#signatures-' + back}><Icon name="back" size={14} />{SIG_FOLDERS.find((f) => f[0] === back)?.[1] || 'Manage'}</a>
      <div className="sg-dhead">
        <div className="grow" style={{ minWidth: 0 }}>
          <h1>{e.name}</h1>
          <div className="dim sg-meta">
            From {e.createdBy?.name} · Sent {stamp(e.createdAt)}{e.completedAt ? ' · Completed ' + stamp(e.completedAt) : ''}
            {c && <> · <a href={'#person-' + c.id}>{fullName(c)}</a></>}
            {tx && <> · <a href={'#tx-' + tx.id}><Icon name="folder" size={11} /> {tx.name}</a></>}
          </div>
        </div>
        <div className="sg-dacts">
          {needsMe(e, account?.email) && me && <button className="btn primary" disabled={busy === 'sign'} onClick={signNow} id="env-sign"><Icon name="edit" size={14} />Sign now</button>}
          {e.status === 'sent' && allSigned && <button className="btn primary" disabled={!!busy} onClick={() => run('fin', 'finalize', { envId: e.id }, 'Signed copy ready')}>Finish signed copy</button>}
          {e.status === 'sent' && e.emailed && !allSigned && <button className="btn" disabled={!!busy} onClick={remindAll} id="env-remind"><Icon name="mail" size={14} />Remind</button>}
          {e.status === 'completed' && <a className="btn primary" href={`/api/esign/file?envId=${e.id}`} target="_blank" rel="noopener"><Icon name="eye" size={14} />Signed copy</a>}
          {e.status === 'completed' && e.cert && <a className="btn" id="env-cert" href={`/api/esign/file?envId=${e.id}&which=certificate`} target="_blank" rel="noopener"><Icon name="check" size={14} />Certificate</a>}
          {e.status === 'sent' && canEdit && <button className="btn" id="env-correct" onClick={() => open({ kind: 'esign', envId: e.id })} title="Fix the document, recipients or fields and send a new request (this one is voided)"><Icon name="edit" size={14} />Correct</button>}
          {e.status === 'sent' && canEdit && !voiding && <button className="btn ghost" id="env-void" onClick={() => { setVoiding(true); setReason(''); }}>Void</button>}
        </div>
      </div>

      <div className={'sg-banner ' + st.tone}><span className={'sg-ic ' + st.tone}><Icon name={st.icon} size={16} /></span><span className="grow"><b>{st.label}</b> <span className="dim">· {st.sub}</span></span>
        {e.status === 'sent' && target && <span className="dim"><Icon name="folder" size={12} /> Will be filed in {target.name}</span>}
      </div>
      {voiding && (
        <div className="panel sg-void">
          <b>Void this request?</b><span className="dim"> Signing links stop working and signers see your reason.</span>
          <div className="row" style={{ gap: 6, marginTop: 8 }}>
            <input className="input grow" aria-label="Reason for voiding" placeholder="Reason" value={reason} onChange={(ev) => setReason(ev.target.value)} autoFocus />
            <button className="btn danger" disabled={!reason.trim() || !!busy} onClick={async () => { if (await run('void', 'void', { envId: e.id, reason: reason.trim() }, 'Voided — the links no longer work')) setVoiding(false); }}>Void request</button>
            <button className="btn ghost" onClick={() => setVoiding(false)}>Cancel</button>
          </div>
        </div>
      )}
      {e.status === 'declined' && <div className="review-note rejected">{e.signers.find((x) => x.status === 'declined')?.name} declined: {e.signers.find((x) => x.status === 'declined')?.declineReason}</div>}
      {e.status === 'voided' && <div className="review-note voided">Voided: {e.voidReason}</div>}

      <div className="sg-cols">
        <div className="panel">
          <div className="panel-h"><h2>Recipients</h2>{e.ordered && <span className="sub">Signing in order</span>}</div>
          <div className="sg-recips">
            {signers.map((x) => { const i = e.signers.indexOf(x); return (
              <div key={x.id} className="sg-rc" style={{ '--c': SIGNER_COLORS[i % SIGNER_COLORS.length] }}>
                {e.ordered && <span className="order-n">{x.order || 1}</span>}
                <span className="sg-av">{x.name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase()}</span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <b className="ellipsis" style={{ display: 'block' }}>{x.name}</b>
                  <span className="dim ellipsis" style={{ display: 'block' }}>{x.email} · {x.role || 'Signer'}</span>
                  <div className="sg-steps">
                    <span className="on">Sent{x.status !== 'queued' ? '' : ' (waiting turn)'}</span>
                    <span className={x.viewedAt ? 'on' : ''}>Opened{x.viewedAt ? ' ' + stamp(x.viewedAt) : ''}</span>
                    {(x.verifiedAt || e.emailed) && <span className={x.verifiedAt ? 'on' : ''} title={x.verifiedBy === 'email' ? 'Opened the link from our email' : 'Typed the code we emailed them'}>Verified{x.verifiedAt ? ' ' + stamp(x.verifiedAt) : ''}</span>}
                    <span className={x.status === 'signed' ? 'on good' : x.status === 'declined' ? 'on bad' : ''}>{x.status === 'declined' ? 'Declined' : 'Signed'}{x.signedAt ? ' ' + stamp(x.signedAt) : ''}</span>
                  </div>
                </div>
                <span className={'env-st ' + x.status}>{SIGNER_STATUS[x.status]}</span>
                {e.status === 'sent' && x.status !== 'signed' && (
                  <span className="env-acts">
                    {!e.emailed && <button className="btn xs" disabled={busy === x.id} onClick={() => linkFor(x)} title="Copy their private signing link"><Icon name="copy" size={12} />Link</button>}
                    {e.emailed && x.status !== 'queued' && <button className="btn xs" disabled={busy === x.id + 'm'} onClick={() => run(x.id + 'm', 'remind', { envId: e.id, signerId: x.id }, 'Reminder sent')}><Icon name="mail" size={12} />Remind</button>}
                  </span>
                )}
              </div>); })}
            {(e.ccs || []).map((x) => (
              <div key={x.email} className="sg-rc cc"><span className="sg-av cc"><Icon name="mail" size={13} /></span><div className="grow" style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: 'block' }}>{x.name || x.email}</b><span className="dim ellipsis" style={{ display: 'block' }}>{x.email}</span></div><span className="env-st">Receives a copy</span></div>
            ))}
          </div>
        </div>
        <div className="sg-colr">
          <div className="panel">
            <div className="panel-h"><h2>Document</h2></div>
            <div className="sg-docs">
              <div className="row" style={{ gap: 10, alignItems: 'center' }}>
                <span className="sg-docic"><Icon name="note" size={18} /></span>
                <div className="grow" style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: 'block' }}>{e.fileName}</b><span className="dim">{e.pageCount ? `${e.pageCount} page${e.pageCount === 1 ? '' : 's'} · ` : ''}{e.fields.length} fields</span></div>
                <a className="btn sm ghost" href={`/api/esign/file?envId=${e.id}&which=original`} target="_blank" rel="noopener">Original</a>
              </div>
              {e.parts?.length > 1 && (
                <div className="sg-parts">{e.parts.map((p, i) => (
                  <div key={i} className="row" style={{ gap: 8, alignItems: 'center' }}>
                    <span className="order-n">{i + 1}</span><span className="grow ellipsis">{p.name} <span className="dim">· {p.count} page{p.count === 1 ? '' : 's'}</span></span>
                    {p.signed?.docId && <a className="dim" href={'#tx-' + p.signed.txId} title="Filed in the transaction"><Icon name="folder" size={12} /></a>}
                    {p.signed && <a className="btn xs ghost" href={`/api/esign/file?envId=${e.id}&part=${i}`} target="_blank" rel="noopener">Signed</a>}
                  </div>
                ))}</div>
              )}
              {e.status === 'completed' && (e.docId && tx
                ? <a className="btn sm" href={'#tx-' + tx.id} style={{ marginTop: 10 }}><Icon name="folder" size={13} />Filed in {tx.name}</a>
                : e.noFile && !filing
                  ? <div className="row sg-nofile" style={{ gap: 8, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}><span className="dim"><Icon name="check" size={13} /> No transaction file needed</span><button className="btn xs ghost" id="env-refile" disabled={!!busy} onClick={() => run('nofile', 'no-file', { envId: e.id, value: false }, 'Back in Needs filing')}>Undo</button><button className="btn xs ghost" onClick={() => setFiling(true)}>File it anyway</button></div>
                  : !filing && <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}><button className="btn sm primary" onClick={() => setFiling(true)}><Icon name="folder" size={13} />File in a transaction</button><button className="btn sm ghost" id="env-nofile" disabled={!!busy} onClick={() => run('nofile', 'no-file', { envId: e.id, value: true }, 'Marked as not needing a transaction file')}>No filing needed</button></div>)}
              {filing && <FileToPicker contactId={e.contactId} onCancel={() => setFiling(false)} onPick={async (txId, item) => { if (await run('file', 'file-to', { envId: e.id, txId, item }, 'Filed — it’s waiting in the review queue')) setFiling(false); }} busy={busy === 'file'} />}
            </div>
          </div>
          {(e.subject || e.message) && (
            <div className="panel">
              <div className="panel-h"><h2>Message</h2></div>
              <div className="sg-docs"><b>{e.subject || `Please sign: ${e.name}`}</b>{e.message && <p className="dim" style={{ whiteSpace: 'pre-wrap', margin: '6px 0 0' }}>{e.message}</p>}</div>
            </div>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-h"><h2>History</h2><span className="sub">Every step, with time and IP address</span></div>
        <div className="sg-hist">
          {(showAll ? events : events.slice(0, 8)).map((x, i) => (
            <div key={i} className="sg-ev"><span className="sg-evdot" /><span className="grow">{x.text}</span><span className="dim">{stamp(x.at)}{x.ip ? ' · ' + x.ip : ''}</span></div>
          ))}
          {events.length > 8 && !showAll && <button className="linkish" style={{ margin: '6px 0 0 22px' }} onClick={() => setShowAll(true)}>Show all {events.length}</button>}
        </div>
      </div>
      <div className="dim sg-id">Envelope ID {e.id}</div>
    </div>
  );
}
