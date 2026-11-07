import { useApp, go, contactOf, userName } from './ctx.js';
import { Icon, Modal, Field, ConfirmButtons, ConfirmSelect } from './ui.jsx';
import { fullName, shortDate, stamp, uid, iso, dayDiff, money, dateInput } from './lib.js';
import { Signatures, VerifyPdf, isPdf } from './esign.jsx';
import { TX_TYPES, DATE_LABELS, PARTY_ROLES, DOC_STATUS, reviewDaysLeft, RETENTION_YEARS } from './txdata.js';

const { useState, useRef } = React;
const EXT_TYPES = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', txt: 'text/plain' };
const fileType = (f) => f.type || EXT_TYPES[(f.name.split('.').pop() || '').toLowerCase()] || '';
const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

export const txDocs = (s, txId) => (s.docs || []).filter((d) => d.txId === txId);
export function txProgress(s, tx) {
  const items = TX_TYPES[tx.type]?.items || [];
  const docs = txDocs(s, tx.id);
  const req = items.filter((i) => i.required);
  const approved = req.filter((i) => docs.some((d) => d.item === i.key && d.status === 'approved')).length;
  const waiting = docs.filter((d) => d.status === 'submitted').length;
  const fix = docs.filter((d) => d.status === 'rejected').length;
  return { approved, required: req.length, waiting, fix, pct: req.length ? Math.round((approved / req.length) * 100) : 0 };
}
function nextDate(tx) {
  const keys = TX_TYPES[tx.type]?.dates || [];
  return keys.map((k) => ({ k, d: tx.dates?.[k] })).filter((x) => x.d && dayDiff(x.d + 'T12:00') >= 0 && x.k !== 'acceptance' && x.k !== 'listed').sort((a, b) => a.d.localeCompare(b.d))[0];
}
const relDays = (d) => { const n = dayDiff(d + 'T12:00'); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : n === -1 ? 'yesterday' : `${-n} days ago`; };

/* ---------- list ---------- */
export function Transactions() {
  const { s, open, account } = useApp();
  const isOwner = !account || account.role === 'owner';
  const queue = (s.docs || []).filter((d) => d.status === 'submitted').sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const [tab, setTab] = useState(isOwner && queue.length ? 'review' : 'open');
  const txs = (s.transactions || []).filter((t) => (tab === 'closed' ? t.status !== 'Open' : t.status === 'Open')).sort((a, b) => (b.updated || b.created).localeCompare(a.updated || a.created));
  return (
    <>
      <div className="page-head">
        <h1>Transactions</h1>
        <div className="seg">
          <button className={tab === 'open' ? 'on' : ''} onClick={() => setTab('open')}>Open</button>
          {isOwner && <button className={tab === 'review' ? 'on' : ''} onClick={() => setTab('review')}>Review queue{queue.length ? ` (${queue.length})` : ''}</button>}
          <button className={tab === 'closed' ? 'on' : ''} onClick={() => setTab('closed')}>Closed & cancelled</button>
        </div>
        <span className="grow" />
        {account && <VerifyPdf />}
        <button className="btn primary" onClick={() => open({ kind: 'tx' })}><Icon name="plus" />New transaction</button>
      </div>

      {tab === 'review' ? <ReviewQueue docs={queue} /> : (
        <div className="card">
          {txs.length ? (
            <div className="table-wrap"><table className="grid">
              <thead><tr><th>Property / file</th><th>Type</th><th className="hide-sm">Client</th><th className="hide-sm">Agent</th><th>Documents</th><th className="hide-sm">Next date</th></tr></thead>
              <tbody>{txs.map((t) => {
                const p = txProgress(s, t); const c = contactOf(s, t.contactId); const nd = nextDate(t);
                return (
                  <tr key={t.id} onClick={() => go('tx-' + t.id)}>
                    <td><div className="pname">{t.name}</div><div className="sub-line">{t.status !== 'Open' ? t.status : 'Opened ' + shortDate(t.created)}</div></td>
                    <td><span className={'pill xs ' + (TX_TYPES[t.type]?.side === 'com' ? '' : 'blue')}>{TX_TYPES[t.type]?.name}</span></td>
                    <td className="hide-sm">{c ? fullName(c) : <span className="dim">—</span>}</td>
                    <td className="hide-sm">{userName(s, t.agentId).split(' ')[0]}</td>
                    <td style={{ minWidth: 170 }}>
                      <div className="row" style={{ gap: 8 }}><div className="bar grow"><i style={{ width: p.pct + '%', background: p.pct === 100 ? 'var(--good)' : undefined }} /></div><span className="num dim">{p.approved}/{p.required}</span></div>
                      <div className="sub-line">{[p.waiting && `${p.waiting} waiting on review`, p.fix && `${p.fix} need changes`].filter(Boolean).join(' · ') || (p.pct === 100 ? 'All required docs approved' : '')}</div>
                    </td>
                    <td className="hide-sm">{nd ? <><div>{DATE_LABELS[nd.k]}</div><div className={'when' + (dayDiff(nd.d + 'T12:00') <= 2 ? ' today' : '')}>{shortDate(nd.d + 'T12:00')} · {relDays(nd.d)}</div></> : <span className="dim">—</span>}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          ) : <div className="empty big"><Icon name="folder" size={34} /><div>{tab === 'closed' ? 'No closed transactions yet.' : 'No open transactions. Start one from a deal, or click New transaction.'}</div></div>}
        </div>
      )}
    </>
  );
}

function ReviewQueue({ docs }) {
  const { s } = useApp();
  if (!docs.length) return <div className="card"><div className="empty big"><Icon name="check" size={34} /><div>Nothing waiting on review.</div></div></div>;
  return (
    <div className="card"><div className="list">
      {docs.map((d) => {
        const tx = (s.transactions || []).find((t) => t.id === d.txId); const left = reviewDaysLeft(d.submittedAt); const v = d.versions.at(-1);
        return (
          <div className="li review-row" key={d.id}>
            <span className={'days-left' + (left <= 2 ? ' urgent' : '')} title="Business days left in ADRE's 10-day review window"><b>{Math.max(left, 0)}</b><span>{left < 0 ? 'overdue' : 'days left'}</span></span>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="pname ellipsis">{d.name}</div>
              <div className="sub-line ellipsis">{tx?.name} · {TX_TYPES[tx?.type]?.name} · uploaded by {v?.by?.name || v?.by?.email} {stamp(v?.at)}{d.versions.length > 1 ? ` · version ${d.versions.length}` : ''}</div>
            </div>
            <a className="btn sm" href={`/api/docs/file?docId=${d.id}`} target="_blank" rel="noopener"><Icon name="eye" size={14} />View</a>
            <button className="btn sm primary" onClick={() => go('tx-' + d.txId)}>Review</button>
          </div>
        );
      })}
    </div></div>
  );
}

/* ---------- new transaction ---------- */
export function TxModal({ deal, onClose }) {
  const { s, dispatch, toast, sides = ['res', 'com'], account } = useApp();
  const types = Object.entries(TX_TYPES).filter(([, t]) => sides.includes(t.side));
  const contact = deal ? contactOf(s, deal.contactId) : null;
  const defaultType = deal ? (deal.pipeline === 'sellers' ? 'listing' : 'buyer') : types[0]?.[0];
  const [f, setF] = useState({ type: defaultType, name: deal?.name || '', contactId: deal?.contactId || '', agentId: deal?.agentId || contact?.agentId || s.me });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ok = f.type && f.name.trim();
  const save = () => {
    if (!ok) return;
    const tx = { id: uid('tx'), type: f.type, side: TX_TYPES[f.type].side, name: f.name.trim(), contactId: f.contactId || null, dealId: deal?.id || null, agentId: f.agentId, status: 'Open', dates: deal?.closeDate ? { coe: dateInput(deal.closeDate) } : {}, parties: [], created: iso(Date.now()), log: [] };
    dispatch({ type: 'tx/save', tx, log: 'Transaction file opened', by: account?.name || null });
    toast('Transaction file opened'); onClose(); go('tx-' + tx.id);
  };
  return (
    <Modal title="New transaction file" icon="folder" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!ok} onClick={save}>Open file</button></>}>
      <form className="modal-b" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Type" full><select id="tx-type" className="input" value={f.type} onChange={set('type')}>{types.map(([k, t]) => <option key={k} value={k}>{t.name}</option>)}</select></Field>
        <Field label="Property address or file name" full><input id="tx-name" className="input" value={f.name} onChange={set('name')} placeholder="1234 E Main St, Phoenix" autoFocus /></Field>
        <Field label="Client"><select id="tx-contact" className="input" value={f.contactId} onChange={set('contactId')}><option value="">None</option>{[...s.contacts].filter((c) => c.stage !== 'Trash').sort((a, b) => fullName(a).localeCompare(fullName(b))).map((c) => <option key={c.id} value={c.id}>{fullName(c)}</option>)}</select></Field>
        <Field label="Agent"><select id="tx-agent" className="input" value={f.agentId} onChange={set('agentId')}>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
        <div className="full dim" style={{ fontSize: 12.5 }}>The checklist for a {TX_TYPES[f.type]?.name.toLowerCase()} is added automatically: {TX_TYPES[f.type]?.items.filter((i) => i.required).length} required documents.</div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/* ---------- transaction file ---------- */
export function TxPage({ tx }) {
  const { s, dispatch, toast, account } = useApp();
  const live = !!account;
  const type = TX_TYPES[tx.type];
  const docs = txDocs(s, tx.id);
  const p = txProgress(s, tx);
  const c = contactOf(s, tx.contactId);
  const save = (patch, log) => dispatch({ type: 'tx/save', tx: { ...tx, ...patch }, log, by: account?.name || null });
  return (
    <div className="tx-page">
      <div className="tx-head panel">
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><a href="#transactions" className="dim back-link"><Icon name="back" size={13} />Transactions</a></div>
          <h1 className="tx-title">{tx.name}</h1>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className={'pill ' + (type?.side === 'com' ? '' : 'blue')}>{type?.name}</span>
            {c && <a href={'#person-' + c.id}>{fullName(c)}</a>}
            <span className="dim">· {userName(s, tx.agentId)}</span>
            <span className="dim">· opened {shortDate(tx.created)}</span>
          </div>
        </div>
        <div className="tx-prog">
          <div className="row" style={{ justifyContent: 'space-between' }}><span className="label">Required documents</span><b className="num">{p.approved}/{p.required}</b></div>
          <div className="bar"><i style={{ width: p.pct + '%', background: p.pct === 100 ? 'var(--good)' : undefined }} /></div>
          <div className="row" style={{ gap: 8 }}><span className="dim" style={{ fontSize: 12.5 }}>Status</span><ConfirmSelect id="tx-status" value={tx.status} onSave={(v) => { save({ status: v, closedAt: v === 'Open' ? null : iso(Date.now()) }, 'Status changed to ' + v); toast('Status updated'); }}>{['Open', 'Closed', 'Cancelled'].map((x) => <option key={x}>{x}</option>)}</ConfirmSelect></div>
        </div>
      </div>

      <div className="tx-grid">
        <div className="col">
          {!live && <div className="banner">Document uploads work on the live site at groundhq.app.</div>}
          <div className="panel">
            <div className="scard-h"><Icon name="tasks" size={15} /><span className="grow">Checklist</span><span className="dim" style={{ fontWeight: 400, fontSize: 13 }}>{type?.items.length} items · {p.waiting} waiting · {p.fix} need changes</span></div>
            <div className="checklist">{type?.items.map((it) => <ChecklistRow key={it.key} tx={tx} item={it} doc={docs.find((d) => d.item === it.key)} live={live} />)}</div>
          </div>
          <div className="panel">
            <div className="scard-h"><Icon name="folder" size={15} /><span className="grow">Other documents</span></div>
            <div className="checklist">
              {docs.filter((d) => d.item === 'other').map((d) => <ChecklistRow key={d.id} tx={tx} item={{ key: 'other', name: d.name, required: false }} doc={d} live={live} />)}
              {live && <OtherUpload tx={tx} />}
            </div>
          </div>
          <div className="retention dim"><Icon name="lock" size={13} />Files can't be deleted. Arizona requires brokers to keep transaction records for {RETENTION_YEARS} years after the transaction ends; uploading a new version keeps the old ones.</div>
        </div>
        <div className="col">
          <Signatures tx={tx} />
          <KeyDates tx={tx} save={save} />
          <Parties tx={tx} save={save} />
          <TxHistory tx={tx} docs={docs} />
        </div>
      </div>
    </div>
  );
}

function useUpload(tx) {
  const { dispatch, toast } = useApp();
  const [busy, setBusy] = useState(null);
  const upload = async (file, { item, docId, name }) => {
    const type = fileType(file);
    if (!type) { toast('Upload a PDF, image, Word or Excel file'); return; }
    setBusy(file.name);
    try {
      const post = async (path, body) => { const r = await fetch('/api/docs/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Upload failed. Try again.'); return d; };
      const u = await post('upload', { txId: tx.id, item, docId, fileName: file.name, size: file.size, type });
      const form = new FormData(); form.append('cacheControl', '3600'); form.append('', file);
      const put = await fetch(u.uploadUrl, { method: 'PUT', body: form, headers: { 'x-upsert': 'false' } });
      if (!put.ok) throw new Error('The file couldn’t be uploaded. Check your connection and try again.');
      const { doc } = await post('commit', { txId: tx.id, docId: u.docId, path: u.path, item, fileName: file.name, size: file.size, type, name });
      dispatch({ type: 'doc/merge', doc });
      toast('Uploaded — waiting on broker review');
    } catch (e) { toast(e.message); }
    setBusy(null);
  };
  return { upload, busy };
}

function FilePick({ onFile, label, busy, primary }) {
  const ref = useRef(null);
  return (
    <>
      <button className={'btn sm' + (primary ? ' primary' : '')} disabled={!!busy} onClick={() => ref.current?.click()}><Icon name="upload" size={14} />{busy ? 'Uploading…' : label}</button>
      <input ref={ref} type="file" hidden accept=".pdf,.jpg,.jpeg,.png,.heic,.doc,.docx,.xls,.xlsx,.txt" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </>
  );
}

function ChecklistRow({ tx, item, doc, live }) {
  const { s, account, dispatch, toast, open } = useApp();
  const outFor = doc && (s.envelopes || []).find((e) => e.docId === doc.id && (e.status === 'sent' || e.status === 'finalizing'));
  const isOwner = account?.role === 'owner';
  const { upload, busy } = useUpload(tx);
  const [reviewing, setReviewing] = useState(null);
  const [note, setNote] = useState('');
  const [showVersions, setShowVersions] = useState(false);
  const status = doc ? doc.status : 'missing';
  const st = DOC_STATUS[status];
  const v = doc?.versions.at(-1);
  const review = async (decision) => {
    try {
      const r = await fetch('/api/docs/review', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ docId: doc.id, decision, note }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Couldn’t save the review.');
      dispatch({ type: 'doc/merge', doc: d.doc }); setReviewing(null); setNote('');
      toast(decision === 'approved' ? 'Approved' : 'Sent back to the agent');
    } catch (e) { toast(e.message); }
  };
  const left = status === 'submitted' ? reviewDaysLeft(doc.submittedAt) : null;
  return (
    <div className={'cl-row st-' + status}>
      <span className="cl-ic" aria-hidden="true">{status === 'approved' ? <Icon name="check" size={13} stroke={3} /> : status === 'rejected' ? <Icon name="x" size={13} stroke={3} /> : status === 'submitted' ? <Icon name="clock" size={13} /> : null}</span>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="cl-name">{item.name}</span>
          {!item.required && item.key !== 'other' && <span className="pill xs">If applicable</span>}
          <span className={'pill xs ' + st.tone}>{st.label}</span>
          {outFor && <span className="pill xs blue">Out for signature · {outFor.signers.filter((x) => x.status === 'signed').length}/{outFor.signers.length} signed</span>}
          {left != null && <span className={'when' + (left <= 2 ? ' late' : '')}>{left < 0 ? `review ${-left} business days overdue` : `${left} business days to review`}</span>}
        </div>
        {item.hint && status === 'missing' && <div className="sub-line">{item.hint}</div>}
        {v && (
          <div className="sub-line">
            {v.signed && <span className="pill xs good" style={{ marginRight: 6 }}>E-signed</span>}<a href={`/api/docs/file?docId=${doc.id}`} target="_blank" rel="noopener">{v.fileName}</a> · {kb(v.size)} · {v.by?.name || v.by?.email} · {stamp(v.at)}
            {doc.versions.length > 1 && <> · <button className="linkish" onClick={() => setShowVersions(!showVersions)}>{doc.versions.length} versions</button></>}
          </div>
        )}
        {showVersions && <div className="versions">{doc.versions.map((x, i) => <div key={i}><a href={`/api/docs/file?docId=${doc.id}&v=${i}`} target="_blank" rel="noopener">v{i + 1} · {x.fileName}</a> <span className="dim">· {stamp(x.at)}</span></div>).reverse()}</div>}
        {doc?.review && <div className={'review-note ' + doc.review.decision}><b>{doc.review.decision === 'approved' ? 'Approved' : 'Needs changes'}</b> by {doc.review.by?.name || doc.review.by?.email} · {stamp(doc.review.at)}{doc.review.note && <div>{doc.review.note}</div>}</div>}
        {reviewing === 'rejected' && (
          <div className="col" style={{ gap: 6, marginTop: 8 }}>
            <textarea id={'note-' + item.key} className="input" placeholder="What needs to change? The agent gets this as a task." value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
            <div className="row" style={{ gap: 6 }}><button className="btn sm danger" disabled={!note.trim()} onClick={() => review('rejected')}>Send back</button><button className="btn sm ghost" onClick={() => { setReviewing(null); setNote(''); }}>Cancel</button></div>
          </div>
        )}
      </div>
      <div className="cl-actions">
        {live && isOwner && status === 'submitted' && !reviewing && <><button className="btn sm ok-btn" onClick={() => review('approved')}><Icon name="check" size={14} />Approve</button><button className="btn sm" onClick={() => setReviewing('rejected')}>Needs changes</button></>}
        {live && isPdf(v) && !v.signed && !outFor && !reviewing && <button className="btn sm" onClick={() => open({ kind: 'esign', txId: tx.id, docId: doc.id })}><Icon name="edit" size={14} />Send for signature</button>}
        {live && <FilePick busy={busy} label={doc ? 'New version' : 'Upload'} onFile={(f) => upload(f, { item: item.key, docId: doc?.id, name: item.name })} />}
      </div>
    </div>
  );
}

function OtherUpload({ tx }) {
  const { upload, busy } = useUpload(tx);
  const [name, setName] = useState('');
  return (
    <div className="cl-row other-add">
      <span className="cl-ic" aria-hidden="true"><Icon name="plus" size={13} /></span>
      <input id="other-name" className="input sm grow" placeholder="Document name (optional), e.g. Termite report" value={name} onChange={(e) => setName(e.target.value)} />
      <FilePick busy={busy} label="Upload" onFile={async (f) => { await upload(f, { item: 'other', name: name.trim() || f.name }); setName(''); }} />
    </div>
  );
}

function KeyDates({ tx, save }) {
  const { toast } = useApp();
  const keys = TX_TYPES[tx.type]?.dates || [];
  const setDate = (k, v) => {
    const dates = { ...(tx.dates || {}), [k]: v || undefined };
    const filled = [];
    // Arizona resale contract defaults; agents can change them.
    if (k === 'acceptance' && v && ['buyer', 'listing'].includes(tx.type)) {
      const plus = (n) => { const [y, m, d] = v.split('-').map(Number); return dateInput(new Date(y, m - 1, d + n)); };
      if (keys.includes('inspectionEnd') && !dates.inspectionEnd) { dates.inspectionEnd = plus(10); filled.push('inspection period (+10 days)'); }
      if (keys.includes('lsu') && !dates.lsu) { dates.lsu = plus(10); filled.push('LSU (+10 days)'); }
    }
    save({ dates }, `${DATE_LABELS[k]} ${v ? 'set to ' + shortDate(v + 'T12:00') : 'cleared'}`);
    toast(filled.length ? 'Saved — also filled ' + filled.join(' and ') + '. Check your contract.' : 'Date saved — reminder task updated');
  };
  return (
    <div className="panel">
      <div className="scard-h"><Icon name="cal" size={15} /><span className="grow">Key dates</span></div>
      <div className="kd-list">{keys.map((k) => <DateRow key={k} milestone={k === 'acceptance' || k === 'listed'} label={DATE_LABELS[k]} value={tx.dates?.[k] || ''} onSave={(v) => setDate(k, v)} />)}</div>
      <div className="scard-empty" style={{ fontSize: 12.5 }}>Each date becomes a task for the agent on that day.</div>
    </div>
  );
}

function DateRow({ label, value, onSave, milestone }) {
  const [v, setV] = useState(value);
  React.useEffect(() => setV(value), [value]);
  const dirty = v !== value;
  const n = value ? dayDiff(value + 'T12:00') : null;
  return (
    <div className="kd-row">
      <span className="kd-label">{label}</span>
      <input type="date" className={'input sm' + (dirty ? ' dirty' : '')} value={v} onChange={(e) => setV(e.target.value)} aria-label={label} onKeyDown={(e) => { if (e.key === 'Enter' && dirty) onSave(v); if (e.key === 'Escape') setV(value); }} />
      {dirty ? <ConfirmButtons onSave={() => onSave(v)} onCancel={() => setV(value)} /> : <span className={'kd-rel' + (n != null && n >= 0 && n <= 3 && !milestone ? ' soon' : n != null && n < 0 && !milestone ? ' past' : '')}>{value ? relDays(value) : ''}</span>}
    </div>
  );
}

function Parties({ tx, save }) {
  const { toast } = useApp();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ role: 'Escrow officer', name: '', company: '', phone: '', email: '' });
  const parties = tx.parties || [];
  const add = () => { if (!f.name.trim()) return; save({ parties: [...parties, { ...f, name: f.name.trim() }] }, `Added ${f.role.toLowerCase()}: ${f.name.trim()}`); setF({ role: 'Escrow officer', name: '', company: '', phone: '', email: '' }); setAdding(false); toast('Added'); };
  return (
    <div className="panel">
      <div className="scard-h"><Icon name="people" size={15} /><span className="grow">Parties</span><button className="round-add" onClick={() => setAdding(true)} aria-label="Add party"><Icon name="plus" size={14} stroke={2.4} /></button></div>
      {parties.length ? <div className="list">{parties.map((x, i) => (
        <div className="li tight" key={i}>
          <div className="grow" style={{ minWidth: 0 }}><div className="ellipsis"><b style={{ fontWeight: 600 }}>{x.name}</b>{x.company && <span className="dim"> · {x.company}</span>}</div><div className="sub-line">{x.role}{x.phone && ' · '}{x.phone && <a href={'tel:' + x.phone}>{x.phone}</a>}{x.email && ' · '}{x.email && <a href={'mailto:' + x.email}>{x.email}</a>}</div></div>
          <button className="icon-btn xs" aria-label={'Remove ' + x.name} onClick={() => save({ parties: parties.filter((_, j) => j !== i) }, `Removed ${x.role.toLowerCase()}: ${x.name}`)}><Icon name="x" size={12} /></button>
        </div>
      ))}</div> : !adding && <div className="scard-empty">No parties yet — add escrow, lender and the other agent.</div>}
      {adding && (
        <div className="party-form">
          <select id="pt-role" className="input sm" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{PARTY_ROLES.map((r) => <option key={r}>{r}</option>)}</select>
          <input id="pt-name" className="input sm" placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
          <input id="pt-company" className="input sm" placeholder="Company" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
          <input id="pt-phone" className="input sm" placeholder="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          <input id="pt-email" className="input sm" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <ConfirmButtons onSave={add} onCancel={() => setAdding(false)} disabled={!f.name.trim()} />
        </div>
      )}
    </div>
  );
}

function TxHistory({ tx, docs }) {
  const events = [
    ...(tx.log || []).map((l) => ({ at: l.at, who: l.by, text: l.text })),
    ...docs.flatMap((d) => d.history.map((h) => ({ at: h.at, who: h.by?.name || h.by?.email, text: `${{ uploaded: 'Uploaded', approved: 'Approved', rejected: 'Sent back', 'sent for signature': 'Sent for signature:', signed: 'E-signed:' }[h.action] || h.action} ${d.name}${h.note && h.action !== 'uploaded' ? ' — ' + h.note : ''}` }))),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <div className="panel">
      <div className="scard-h"><Icon name="list" size={15} /><span className="grow">History</span></div>
      {events.length ? <div className="list">{events.slice(0, 40).map((e, i) => (
        <div className="li tight hist" key={i}><div className="grow"><div>{e.text}</div><div className="sub-line">{e.who ? e.who + ' · ' : ''}{stamp(e.at)}</div></div></div>
      ))}</div> : <div className="scard-empty">No history yet</div>}
    </div>
  );
}
