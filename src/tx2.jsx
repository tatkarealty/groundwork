// Transaction file, new layout (preview): a compact header, tabs, a checklist grouped by what
// needs doing, an "Unsorted" tray for dropped files, a side preview, and a key-date timeline.
// It reuses the same data and actions as the classic layout in tx.jsx.
import { useApp, contactOf, userName, canReview } from './ctx.js';
import { Icon, ConfirmButtons, ConfirmSelect } from './ui.jsx';
import { fullName, shortDate, stamp, iso, dayDiff } from './lib.js';
import { Signatures, loadPdfJs, PageCanvas } from './esign.jsx';
import { SendReviewModal, OutsideReviews } from './outside-review.jsx';
import { EscrowCard } from './escrow.jsx';
import { TX_TYPES, DATE_LABELS, RETENTION_YEARS } from './txdata.js';
import { TxPage, txDocs, txProgress, relDays, kb, fileType, useUpload, useDocRow, FilePick, OtherUpload, DeleteTxModal, TxDetails, Parties, TxHistory, saveTxDate } from './tx.jsx';

const { useState, useRef, useEffect } = React;
const LAYOUT_KEY = 'gw.txLayout';
export const getLayout = () => { try { return localStorage.getItem(LAYOUT_KEY) || 'classic'; } catch { return 'classic'; } };
export const setLayout = (v) => { try { localStorage.setItem(LAYOUT_KEY, v); } catch { /* private mode */ } window.dispatchEvent(new Event('gw-layout')); };
export function useLayout() {
  const [v, setV] = useState(getLayout);
  useEffect(() => { const f = () => setV(getLayout()); window.addEventListener('gw-layout', f); return () => window.removeEventListener('gw-layout', f); }, []);
  return v;
}
const TAB_KEY = 'gw.txTab';
const MILESTONES = ['acceptance', 'listed'];

// Guess which checklist item a file is from its name. First match that this transaction has wins.
const GUESS = [
  ['counters', /counter|addend/], ['binsr', /binsr|inspection notice|seller.?s response/], ['inspection', /inspection/],
  ['spds', /spds|property disclosure/], ['clue', /\bclue\b|claims history/], ['lead', /lead.?based|lead paint|\blbp\b/],
  ['agency', /agency/], ['lsu', /\blsu\b|loan status/], ['appraisal', /apprais/], ['hoa', /\bhoa\b|homeowner/], ['wire', /wire/],
  ['settlement', /settlement|closing disclosure|\balta\b|\bcd\b|\bhud\b/], ['cda', /\bcda\b|disbursement/], ['commission', /commission/],
  ['emd', /earnest|\bemd\b|receipt/], ['bba', /buyer.?broker|\bbba\b|employment/], ['listing', /listing agreement|listing contract|exclusive right/],
  ['mls', /\bmls\b|data input|profile sheet/], ['loi', /\bloi\b|letter of intent/], ['psa', /\bpsa\b|purchase (and|&) sale|purchase agreement/],
  ['amend', /amend/], ['dd', /due diligence/], ['estoppel', /estoppel/], ['title', /title/], ['rep', /representation|\brep\b/],
  ['owneragreement', /owner agreement|management agreement/], ['application', /application/], ['movein', /move.?in/], ['deposit', /deposit/],
  ['lease', /lease/], ['contract', /contract|purchase|\brpc\b|resale/],
];
export function guessItem(fileName, items) {
  const n = ' ' + String(fileName).toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[_\-.]+/g, ' ') + ' ';
  const keys = new Set(items.map((i) => i.key));
  return GUESS.find(([k, re]) => keys.has(k) && re.test(n))?.[0] || '';
}

/* ---------------- page ---------------- */
export function TxPage2({ tx }) {
  const { s, dispatch, toast, account } = useApp();
  const live = !!account;
  const type = TX_TYPES[tx.type];
  const docs = txDocs(s, tx.id);
  const p = txProgress(s, tx);
  const c = contactOf(s, tx.contactId);
  const save = (patch, log) => dispatch({ type: 'tx/save', tx: { ...tx, ...patch }, log, by: account?.name || null });
  const [tab, setTabState] = useState(() => { try { return sessionStorage.getItem(TAB_KEY) || 'docs'; } catch { return 'docs'; } });
  const setTab = (t) => { setTabState(t); try { sessionStorage.setItem(TAB_KEY, t); } catch { /* ignore */ } };
  const [delOpen, setDelOpen] = useState(false);
  const [sendRev, setSendRev] = useState(false);
  const [preview, setPreview] = useState(null); // { docId, v }
  const [tray, setTray] = useState([]); // dropped files waiting to be sorted
  const [dragging, setDragging] = useState(false);
  const envs = (s.envelopes || []).filter((e) => e.txId === tx.id);
  const locked = docs.some((d) => ['approved', 'rejected'].includes(d.status) || d.versions.some((v) => v.signed)) || envs.some((e) => e.status === 'completed');
  const canPurge = live && (account.role === 'owner' || (!locked && (account.role === 'lead' || tx.agentId === s.me)));
  const attention = p.waiting + p.fix;
  const addFiles = (list) => {
    const files = [...list].filter((f) => fileType(f));
    if (files.length < list.length) toast('Some files were skipped. Use PDF, image, Word or Excel files.');
    if (!files.length) return;
    setTray((t) => [...t, ...files.map((f) => ({ id: Math.random().toString(36).slice(2), file: f, item: guessItem(f.name, type.items) }))]);
    setTab('docs');
  };
  // Drop files anywhere on the page to add them to the Unsorted tray.
  const dragDepth = useRef(0);
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const dz = live && tx.status === 'Open' ? {
    onDragEnter: (e) => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth.current++; setDragging(true); },
    onDragOver: (e) => { if (hasFiles(e)) e.preventDefault(); },
    onDragLeave: () => { if (--dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false); } },
    onDrop: (e) => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth.current = 0; setDragging(false); addFiles(e.dataTransfer.files); },
  } : {};

  const coe = tx.dates?.coe;
  const coeN = coe ? dayDiff(coe + 'T12:00') : null;
  const upcoming = (type?.dates || []).filter((k) => !MILESTONES.includes(k) && k !== 'coe' && tx.dates?.[k] && dayDiff(tx.dates[k] + 'T12:00') >= 0)
    .sort((a, b) => tx.dates[a].localeCompare(tx.dates[b])).slice(0, 3);
  const tabs = [['docs', 'Documents', attention], ['dates', 'Dates & details', null], ['parties', 'Parties', (tx.parties || []).length || null], ['activity', 'Activity', null]];

  return (
    <div className={'tx2' + (dragging ? ' dragging' : '')} {...dz}>
      {sendRev && <SendReviewModal tx={tx} docs={docs} onClose={() => setSendRev(false)} />}
      {delOpen && <DeleteTxModal tx={tx} docs={docs} envs={envs} locked={locked} onClose={() => setDelOpen(false)} />}
      {preview && <Preview tx={tx} docId={preview.docId} vIndex={preview.v} live={live} save={save} onClose={() => setPreview(null)} />}
      {dragging && <div className="tx2-drop" aria-hidden="true"><div><Icon name="upload" size={28} /><b>Drop to add to Unsorted</b><span>You’ll pick which checklist item each file is next.</span></div></div>}

      <header className="tx2-head panel">
        <div className="tx2-id">
          <a href={tx.status === 'Open' ? '#transactions-open' : '#transactions-closed'} className="dim back-link"><Icon name="back" size={13} />{tx.status === 'Open' ? 'Open files' : 'Closed & cancelled'}</a>
          <h1 className="tx-title">{tx.name}</h1>
          <div className="tx2-meta">
            <span className={'pill ' + (type?.side === 'com' ? '' : 'blue')}>{type?.name}</span>
            {c && <a href={'#person-' + c.id}>{fullName(c)}</a>}
            <span className="dim">{userName(s, tx.agentId)}</span>
            <span className="dim">opened {shortDate(tx.created)}</span>
          </div>
        </div>
        <div className="tx2-stats">
          <div className="tx2-stat"><Ring pct={p.pct} done={p.pct === 100} /><div><b className="num">{p.approved}/{p.required}</b><span>required approved</span></div></div>
          <div className="tx2-stat">
            <div className={'tx2-count' + (coeN != null && coeN >= 0 && coeN <= 7 ? ' soon' : '')}>{tx.status !== 'Open' ? <Icon name="check" size={18} /> : coeN == null ? '—' : coeN < 0 ? <Icon name="check" size={18} /> : coeN}</div>
            <div><b>{tx.status !== 'Open' ? tx.status : coeN == null ? 'No closing date' : coeN < 0 ? 'Closing date passed' : coeN === 0 ? 'Closes today' : `day${coeN === 1 ? '' : 's'} to close`}</b><span>{coe ? shortDate(coe + 'T12:00') : <button className="linkish" onClick={() => setTab('dates')}>Add close of escrow</button>}</span></div>
          </div>
          <div className="tx2-status">
            <ConfirmSelect id="tx-status" value={tx.status} onSave={(v) => { save({ status: v, closedAt: v === 'Open' ? null : iso(Date.now()) }, 'Status changed to ' + v); toast('Status updated'); }}>{['Open', 'Closed', 'Cancelled'].map((x) => <option key={x}>{x}</option>)}</ConfirmSelect>
          </div>
        </div>
        {upcoming.length > 0 && <div className="tx2-next">{upcoming.map((k) => { const n = dayDiff(tx.dates[k] + 'T12:00'); return (
          <button key={k} className={'tx2-chip' + (n <= 3 ? ' soon' : '')} onClick={() => setTab('dates')}><b>{DATE_LABELS[k]}</b> {relDays(tx.dates[k])}</button>
        ); })}</div>}
      </header>

      <nav className="tx2-tabs" role="tablist" aria-label="Transaction sections">
        {tabs.map(([k, label, n]) => (
          <button key={k} role="tab" id={'tab-' + k} aria-selected={tab === k} aria-controls={'panel-' + k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}{n ? <span className={'tx2-badge' + (k === 'docs' ? ' hot' : '')}>{n}</span> : null}</button>
        ))}
        <span className="grow" />
        <button className="linkish tx2-classic" onClick={() => setLayout('classic')}>Classic layout</button>
        {canPurge && <button className="btn xs ghost danger" id="del-tx" onClick={() => setDelOpen(true)}><Icon name="trash" size={12} />Delete file</button>}
      </nav>

      <div role="tabpanel" id={'panel-' + tab} aria-labelledby={'tab-' + tab}>
        {tab === 'docs' && (
          <div className="tx2-docs">
            <div className="col">
              {!live && <div className="banner">Document uploads work on the live site at groundhq.app.</div>}
              {live && tx.status === 'Open' && <Tray tx={tx} items={type.items} docs={docs} tray={tray} setTray={setTray} addFiles={addFiles} />}
              <Checklist tx={tx} items={type.items} docs={docs} live={live} save={save} p={p} onPreview={(docId, v) => setPreview({ docId, v })} onSendReview={live && docs.some((d) => d.versions?.length) ? () => setSendRev(true) : null} />
              <div className="retention dim"><Icon name="lock" size={13} />A wrong file can be deleted while it's still waiting on review. Real transaction records must be kept {RETENTION_YEARS} years after the transaction ends (Arizona).</div>
            </div>
            <div className="col tx2-rail">
              <EscrowCard tx={tx} docs={docs} save={save} />
              <Signatures tx={tx} />
              <OutsideReviews tx={tx} docs={docs} />
            </div>
          </div>
        )}
        {tab === 'dates' && <div className="tx2-two"><Timeline tx={tx} save={save} /><TxDetails tx={tx} save={save} /></div>}
        {tab === 'parties' && <div className="tx2-narrow"><Parties tx={tx} save={save} /></div>}
        {tab === 'activity' && <div className="tx2-narrow"><TxHistory tx={tx} docs={docs} /></div>}
      </div>
    </div>
  );
}

function Ring({ pct, done }) {
  const r = 17, C = 2 * Math.PI * r;
  return (
    <svg className="tx2-ring" width="42" height="42" viewBox="0 0 42 42" aria-hidden="true">
      <circle cx="21" cy="21" r={r} fill="none" stroke="var(--line)" strokeWidth="5" />
      <circle cx="21" cy="21" r={r} fill="none" stroke={done ? 'var(--good)' : 'var(--blue)'} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(pct / 100) * C} ${C}`} transform="rotate(-90 21 21)" />
    </svg>
  );
}

/* ---------------- unsorted tray ---------------- */
function Tray({ tx, items, docs, tray, setTray, addFiles }) {
  const { upload } = useUpload(tx);
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const setItem = (id, item) => setTray((t) => t.map((x) => (x.id === id ? { ...x, item } : x)));
  const drop = (id) => setTray((t) => t.filter((x) => x.id !== id));
  const sorted = tray.filter((x) => x.item);
  const uploadAll = async () => {
    setBusy(true);
    for (const x of sorted) {
      const it = items.find((i) => i.key === x.item);
      const existing = x.item === 'other' ? null : docs.find((d) => d.item === x.item);
      await upload(x.file, { item: x.item, docId: existing?.id, name: x.item === 'other' ? x.file.name.replace(/\.[a-z0-9]+$/i, '') : it?.name });
      drop(x.id);
    }
    setBusy(false);
  };
  return (
    <div className={'panel tx2-tray' + (tray.length ? ' has' : '')}>
      <input ref={ref} type="file" multiple hidden accept=".pdf,.jpg,.jpeg,.png,.heic,.doc,.docx,.xls,.xlsx,.txt" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      {!tray.length ? (
        <button className="tx2-dropzone" id="tray-browse" onClick={() => ref.current?.click()}>
          <Icon name="upload" size={16} /><span className="dz-mouse"><b>Drop files anywhere on this page</b> or click to choose. Sort them into the checklist after.</span><span className="dz-touch"><b>Add files</b> and sort them into the checklist after.</span>
        </button>
      ) : (
        <>
          <div className="scard-h"><Icon name="inbox" size={15} /><span className="grow">Unsorted <span className="dim" style={{ fontWeight: 400 }}>· {tray.length} file{tray.length === 1 ? '' : 's'}, not saved until uploaded</span></span>
            <button className="btn xs ghost" onClick={() => ref.current?.click()}><Icon name="plus" size={12} />Add files</button>
          </div>
          <div className="tx2-tray-list">
            {tray.map((x) => (
              <div className="tx2-tray-row" key={x.id}>
                <Icon name="note" size={15} />
                <div className="grow ellipsis"><b>{x.file.name}</b> <span className="dim">· {kb(x.file.size)}</span></div>
                <select className={'input sm' + (x.item ? '' : ' need')} aria-label={'Checklist item for ' + x.file.name} value={x.item} onChange={(e) => setItem(x.id, e.target.value)}>
                  <option value="">Which document is this?</option>
                  {items.map((i) => { const has = docs.some((d) => d.item === i.key && d.versions?.length); return <option key={i.key} value={i.key}>{i.name}{has ? ' (new version)' : ''}</option>; })}
                  <option value="other">Other document</option>
                </select>
                <button className="icon-btn xs" aria-label={'Remove ' + x.file.name} onClick={() => drop(x.id)}><Icon name="x" size={12} /></button>
              </div>
            ))}
          </div>
          <div className="tx2-tray-foot">
            <span className="dim">{sorted.length < tray.length ? `${tray.length - sorted.length} still need a checklist item.` : 'All sorted. Each goes to broker review after upload.'}</span>
            <button className="btn sm primary" id="tray-upload" disabled={!sorted.length || busy} onClick={uploadAll}><Icon name="upload" size={14} />{busy ? 'Uploading…' : `Upload ${sorted.length || ''} sorted`.replace('  ', ' ')}</button>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- grouped checklist ---------------- */
function Checklist({ tx, items, docs, live, save, p, onPreview, onSendReview }) {
  const { account } = useApp();
  const broker = !!account && canReview(account);
  const [showDone, setShowDone] = useState(false);
  const rows = items.map((it) => ({ it, doc: docs.find((d) => d.item === it.key) }));
  const st = ({ it, doc }) => (doc?.versions?.length ? doc.status : !it.required && (tx.na || []).includes(it.key) ? 'na' : 'missing');
  const attn = rows.filter((r) => ['submitted', 'rejected'].includes(st(r)));
  const todo = rows.filter((r) => st(r) === 'missing').sort((a, b) => Number(b.it.required) - Number(a.it.required));
  const done = rows.filter((r) => ['approved', 'na'].includes(st(r)));
  const others = docs.filter((d) => d.item === 'other' && d.versions.length);
  const row = ({ it, doc }) => <Row key={it.key} tx={tx} item={it} doc={doc} live={live} save={save} onPreview={onPreview} />;
  return (
    <div className="panel tx2-list">
      <div className="scard-h"><Icon name="tasks" size={15} /><span className="grow">Checklist</span>
        {p.complete ? <span className="pill xs good">File complete</span> : <span className="dim" style={{ fontWeight: 400, fontSize: 13 }}>{p.done} of {p.total} done</span>}
        {onSendReview && <button className="btn xs" id="send-review" style={{ marginLeft: 8 }} onClick={onSendReview} title="Email documents to a broker who isn’t on Groundwork"><Icon name="mail" size={12} />Send for review</button>}
      </div>
      {attn.length > 0 && <Group id="g-attn" title={broker ? 'Waiting on review' : 'Needs attention'} note={broker ? 'Approve or send back. Arizona gives brokers 10 business days.' : 'With your broker, or sent back to you.'} tone="hot">{attn.map(row)}</Group>}
      {todo.length > 0 && <Group id="g-todo" title="To do" note={`${todo.filter((r) => r.it.required).length} required`}>{todo.map(row)}</Group>}
      {done.length > 0 && (
        <div className="tx2-group">
          <button className="tx2-gh linkish-h" id="g-done" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}><Icon name={showDone ? 'down' : 'next'} size={13} /><b>Done</b><span className="dim">{done.length}</span></button>
          {showDone && <div className="checklist">{done.map(row)}</div>}
        </div>
      )}
      <div className="tx2-group">
        <div className="tx2-gh"><b>Other documents</b>{others.length > 0 && <span className="dim">{others.length}</span>}</div>
        <div className="checklist">
          {others.map((d) => <Row key={d.id} tx={tx} item={{ key: 'other', name: d.name, required: false }} doc={d} live={live} save={save} onPreview={onPreview} />)}
          {live && <OtherUpload tx={tx} />}
        </div>
      </div>
    </div>
  );
}

function Group({ id, title, note, tone, children }) {
  return (
    <div className={'tx2-group' + (tone ? ' ' + tone : '')}>
      <div className="tx2-gh" id={id}><b>{title}</b>{note && <span className="dim">{note}</span>}</div>
      <div className="checklist">{children}</div>
    </div>
  );
}

const STATUS_TEXT = { missing: '', submitted: 'Waiting on review', rejected: 'Sent back', approved: 'Approved', na: 'Not needed' };
function Row({ tx, item, doc, live, save, onPreview }) {
  const r = useDocRow({ tx, item, doc, live, save });
  const { hasFile, na, setNa, status, v, outFor, left, isOwner, reviewing, setReviewing, note, setNote, review, canDelete, delAsk, setDelAsk, delFile, upload, busy } = r;
  const [over, setOver] = useState(false);
  const optional = !item.required && item.key !== 'other';
  // Drop a file straight onto a row to upload it to that item.
  const rowDrop = live && !na ? {
    onDragOver: (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); e.stopPropagation(); setOver(true); } },
    onDragLeave: () => setOver(false),
    onDrop: (e) => { const f = e.dataTransfer?.files?.[0]; if (!f) return; e.preventDefault(); e.stopPropagation(); setOver(false); upload(f, { item: item.key, docId: doc?.id, name: item.name }); },
  } : {};
  return (
    <div className={'cl-row tx2-row st-' + status + (over ? ' over' : '')} {...rowDrop}>
      {optional && !hasFile
        ? <button type="button" className="cl-ic cl-toggle" role="checkbox" aria-checked={na} aria-label={(na ? 'Put back: ' : 'Mark not needed: ') + item.name} title={na ? 'Not needed. Click to put it back.' : 'Doesn’t apply? Click to check it off.'} onClick={() => setNa(!na)}>{na && <Icon name="check" size={13} stroke={3} />}</button>
        : <span className="cl-ic" aria-hidden="true">{status === 'approved' || status === 'na' ? <Icon name="check" size={13} stroke={3} /> : status === 'rejected' ? <Icon name="x" size={13} stroke={3} /> : status === 'submitted' ? <Icon name="clock" size={13} /> : null}</span>}
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="tx2-rname"><span className="cl-name">{item.name}</span>{optional && !na && !hasFile && <span className="dim tx2-opt">If applicable</span>}</div>
        <div className="sub-line tx2-rmeta">
          {STATUS_TEXT[status] && <span className={'tx2-st st-' + status}>{STATUS_TEXT[status]}{left != null ? ` · ${left < 0 ? `${-left} days overdue` : `${left} days left`}` : ''}</span>}
          {outFor && <span className="tx2-st st-out">Out for signature {outFor.signers.filter((x) => x.status === 'signed').length}/{outFor.signers.length}</span>}
          {v && <><button className="linkish tx2-file" onClick={() => onPreview(doc.id, doc.versions.length - 1)}>{v.signed && <span className="tx2-esigned">E-signed</span>}{v.fileName}</button><span className="dim">{kb(v.size)} · {stamp(v.at)}</span>{doc.versions.length > 1 && <span className="dim">v{doc.versions.length}</span>}</>}
          {!v && status === 'missing' && item.hint && <span className="dim">{item.hint}</span>}
        </div>
        {doc?.review?.decision === 'rejected' && status === 'rejected' && doc.review.note && <div className="review-note rejected"><b>Sent back</b> by {doc.review.by?.name || doc.review.by?.email}: {doc.review.note}</div>}
        {delAsk && canDelete && (
          <div className="rm-confirm"><b>Delete “{v.fileName}”?</b> <span className="dim">It hasn’t been reviewed yet, so it’s removed for good.</span>
            <div className="row" style={{ gap: 6, marginTop: 8 }}><button className="btn sm danger" id="del-file" onClick={delFile}>Delete file</button><button className="btn sm ghost" onClick={() => setDelAsk(false)}>Cancel</button></div></div>
        )}
        {reviewing === 'rejected' && (
          <div className="col" style={{ gap: 6, marginTop: 8 }}>
            <textarea className="input" placeholder="What needs to change? The agent gets this as a task." value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
            <div className="row" style={{ gap: 6 }}><button className="btn sm danger" disabled={!note.trim()} onClick={() => review('rejected')}>Send back</button><button className="btn sm ghost" onClick={() => { setReviewing(null); setNote(''); }}>Cancel</button></div>
          </div>
        )}
      </div>
      <div className="cl-actions tx2-actions">
        {live && isOwner && status === 'submitted' && !reviewing && <><button className="btn sm ok-btn" onClick={() => review('approved')}><Icon name="check" size={14} />Approve</button><button className="btn sm" onClick={() => setReviewing('rejected')}>Send back</button></>}
        {canDelete && !delAsk && <button className="icon-btn xs tx2-hover" aria-label={'Delete ' + v.fileName} title="Delete this file" onClick={() => setDelAsk(true)}><Icon name="trash" size={13} /></button>}
        {live && !na && <span className={hasFile || status !== 'missing' ? 'tx2-hover' : ''}><FilePick busy={busy} label={hasFile ? 'New version' : 'Upload'} onFile={(f) => upload(f, { item: item.key, docId: doc?.id, name: item.name })} /></span>}
      </div>
    </div>
  );
}

/* ---------------- side preview ---------------- */
function Preview({ tx, docId, vIndex, live, save, onClose }) {
  const { s } = useApp();
  const doc = (s.docs || []).find((d) => d.id === docId);
  const [vi, setVi] = useState(vIndex);
  const [pages, setPages] = useState(null);
  const [img, setImg] = useState(null);
  const [err, setErr] = useState('');
  const v = doc?.versions[vi];
  const item = TX_TYPES[tx.type]?.items.find((i) => i.key === doc?.item) || { key: 'other', name: doc?.name, required: false };
  const r = useDocRow({ tx, item, doc, live, save });
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  useEffect(() => {
    if (!v) return;
    let gone = false, url = null;
    setPages(null); setImg(null); setErr('');
    (async () => {
      try {
        const isPdf = v.type === 'application/pdf' || /\.pdf$/i.test(v.fileName);
        const isImg = /^image\/(png|jpe?g|gif|webp)$/.test(v.type || '');
        if (!isPdf && !isImg) { setErr('noview'); return; }
        const res = await fetch(`/api/docs/file?docId=${doc.id}&v=${vi}`, { credentials: 'same-origin' });
        if (!res.ok) throw new Error('The file didn’t load.');
        const bytes = await res.arrayBuffer();
        if (gone) return;
        if (isImg) { url = URL.createObjectURL(new Blob([bytes], { type: v.type })); setImg(url); return; }
        const lib = await loadPdfJs();
        const pdf = await lib.getDocument({ data: bytes, isEvalSupported: false }).promise;
        const list = [];
        for (let i = 1; i <= pdf.numPages; i++) list.push(await pdf.getPage(i));
        if (!gone) setPages(list);
      } catch (e) { if (!gone) setErr(e.message || 'The file didn’t load.'); }
    })();
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [docId, vi]);
  if (!doc || !v) return null;
  const latest = vi === doc.versions.length - 1;
  return (
    <div className="tx2-preview-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="tx2-preview" role="dialog" aria-modal="true" aria-label={'Preview: ' + doc.name}>
        <div className="tx2-pv-h">
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="ellipsis"><b>{doc.name}</b></div>
            <div className="sub-line ellipsis">{v.fileName} · {kb(v.size)} · {v.by?.name || v.by?.email} · {stamp(v.at)}</div>
          </div>
          {doc.versions.length > 1 && <select className="input sm" aria-label="Version" value={vi} onChange={(e) => setVi(Number(e.target.value))}>{doc.versions.map((x, i) => <option key={i} value={i}>Version {i + 1}{i === doc.versions.length - 1 ? ' (latest)' : ''}</option>)}</select>}
          <a className="btn sm ghost" href={`/api/docs/file?docId=${doc.id}&v=${vi}`} target="_blank" rel="noopener" title="Open in a new tab"><Icon name="ext" size={14} /></a>
          <a className="btn sm ghost" href={`/api/docs/file?docId=${doc.id}&v=${vi}&download=1`} >Download</a>
          <button className="icon-btn" aria-label="Close preview" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        {latest && (r.status === 'submitted' && r.isOwner && live || v.cert) && (
          <div className="tx2-pv-act">
            {r.status === 'submitted' && r.isOwner && live && !r.reviewing && <><button className="btn sm ok-btn" id="pv-approve" onClick={() => r.review('approved')}><Icon name="check" size={14} />Approve</button><button className="btn sm" onClick={() => r.setReviewing('rejected')}>Send back</button><span className="dim">{r.left != null ? `${Math.max(r.left, 0)} business days left to review` : ''}</span></>}
            {r.reviewing === 'rejected' && <div className="row grow" style={{ gap: 6 }}><input className="input sm grow" placeholder="What needs to change?" value={r.note} onChange={(e) => r.setNote(e.target.value)} autoFocus /><button className="btn sm danger" disabled={!r.note.trim()} onClick={() => r.review('rejected')}>Send back</button><button className="btn sm ghost" onClick={() => r.setReviewing(null)}>Cancel</button></div>}
            <span className="grow" />
            {v.cert && <a className="btn sm ghost" href={`/api/docs/file?docId=${doc.id}&v=${vi}&cert=1`} target="_blank" rel="noopener">Certificate</a>}
          </div>
        )}
        <div className="tx2-pv-body">
          {err === 'noview' ? <div className="empty">This file type can’t be previewed here. <a href={`/api/docs/file?docId=${doc.id}&v=${vi}&download=1`}>Download it</a> to open it.</div>
            : err ? <div className="empty">{err} <a href={`/api/docs/file?docId=${doc.id}&v=${vi}`} target="_blank" rel="noopener">Open it in a new tab</a>.</div>
            : img ? <img src={img} alt={v.fileName} />
            : pages ? pages.map((pg, i) => <div className="tx2-page" key={i}><PageCanvas pg={pg} /></div>)
            : <div className="empty">Loading…</div>}
        </div>
      </aside>
    </div>
  );
}

/* ---------------- key-date timeline ---------------- */
function Timeline({ tx, save }) {
  const { toast } = useApp();
  const keys = TX_TYPES[tx.type]?.dates || [];
  const [edit, setEdit] = useState(null);
  const [val, setVal] = useState('');
  const set = keys.filter((k) => tx.dates?.[k]).sort((a, b) => tx.dates[a].localeCompare(tx.dates[b]));
  const unset = keys.filter((k) => !tx.dates?.[k]);
  const nextKey = set.find((k) => !MILESTONES.includes(k) && dayDiff(tx.dates[k] + 'T12:00') >= 0);
  const start = (k) => { setEdit(k); setVal(tx.dates?.[k] || ''); };
  const done = () => { if (val !== (tx.dates?.[edit] || '')) saveTxDate(tx, save, toast, edit, val); setEdit(null); };
  const item = (k) => {
    const d = tx.dates?.[k], n = d ? dayDiff(d + 'T12:00') : null;
    const past = n != null && n < 0, ms = MILESTONES.includes(k);
    return (
      <li key={k} className={'kdt-item' + (past ? ' past' : '') + (k === nextKey ? ' next' : '') + (!d ? ' unset' : '') + (n != null && n >= 0 && n <= 3 && !ms ? ' soon' : '')}>
        <span className="kdt-dot" aria-hidden="true">{past && <Icon name="check" size={10} stroke={3} />}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="kdt-label">{DATE_LABELS[k]}</div>
          {edit === k ? (
            <div className="row" style={{ gap: 6, marginTop: 4 }}>
              <input type="date" className="input sm" aria-label={DATE_LABELS[k]} value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') setEdit(null); }} autoFocus />
              <ConfirmButtons onSave={done} onCancel={() => setEdit(null)} />
            </div>
          ) : <button className="linkish kdt-when" onClick={() => start(k)}>{d ? <>{shortDate(d + 'T12:00')} <span className="dim">· {relDays(d)}</span></> : 'Add date'}</button>}
        </div>
      </li>
    );
  };
  return (
    <div className="panel">
      <div className="scard-h"><Icon name="cal" size={15} /><span className="grow">Key dates</span></div>
      <ol className="kdt">{set.map(item)}</ol>
      {unset.length > 0 && <><div className="kdt-sub">Not set yet</div><ol className="kdt kdt-unset">{unset.map(item)}</ol></>}
      <div className="scard-empty" style={{ fontSize: 12.5 }}>Each date becomes a task for the agent on that day.</div>
    </div>
  );
}

// Only Tatka Realty sees the new layout while it's in preview.
export const previewAllowed = (account) => !!account && (!account.company || account.company.id === 'main');
export function TxScreen({ tx }) {
  const { account } = useApp();
  const layout = useLayout();
  return previewAllowed(account) && layout === 'new' ? <TxPage2 tx={tx} /> : <TxPage tx={tx} />;
}
