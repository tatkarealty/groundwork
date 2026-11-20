// Groundwork e-sign, sender side: place fields on a PDF, send it, and track signatures.
import { useApp } from './ctx.js';
import { Icon } from './ui.jsx';
import { fullName, stamp } from './lib.js';
import { SIGNER_COLORS, ENV_STATUS, SIGNER_STATUS } from './esigndata.js';
import { TX_TYPES } from './txdata.js';

const { useState, useEffect, useRef } = React;
const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
let pdfjsP;
export function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return (pdfjsP ||= new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = CDN + 'pdf.min.js';
    s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdf.worker.min.js'; res(window.pdfjsLib); };
    s.onerror = () => { pdfjsP = null; rej(new Error('The PDF viewer didn’t load. Check your connection.')); };
    document.head.appendChild(s);
  }));
}
export const isPdf = (v) => !!v && (v.type === 'application/pdf' || /\.pdf$/i.test(v.fileName || ''));
export async function esignApi(path, body) {
  const r = await fetch('/api/esign/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Try again.');
  return d;
}

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/* ================= prepare & send ================= */
// Uploads a PDF to the sender's drafts folder (for requests started from the Signatures tab).
export async function uploadDraft(file) {
  const u = await esignApi('upload', { fileName: file.name, size: file.size, type: file.type || 'application/pdf' });
  const form = new FormData(); form.append('cacheControl', '3600'); form.append('', file);
  const put = await fetch(u.uploadUrl, { method: 'PUT', body: form, headers: { 'x-upsert': 'false' } });
  if (!put.ok) throw new Error('The PDF couldn’t be uploaded. Check your connection and try again.');
  return u.path;
}

export function PageCanvas({ pg }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const w = c.parentElement.clientWidth || 800;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const v1 = pg.getViewport({ scale: 1 });
    const vp = pg.getViewport({ scale: (w / v1.width) * dpr });
    c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
    const task = pg.render({ canvasContext: c.getContext('2d'), viewport: vp });
    return () => task.cancel?.();
  }, [pg]);
  return <canvas ref={ref} />;
}

/* ================= tracking on the transaction page ================= */
// One signing request: who's signed, and what you can do next. Used on the Signatures tab and in transaction files.
export function EnvelopeRow({ e, context }) {
  const { s, dispatch, toast, account, open } = useApp();
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [filing, setFiling] = useState(false);
  const [busy, setBusy] = useState(null);
  const act = async (key, path, body, msg) => {
    setBusy(key);
    try {
      const d = await esignApi(path, body);
      if (d.envelope) dispatch({ type: 'env/merge', envelope: d.envelope });
      if (d.doc) dispatch({ type: 'doc/merge', doc: d.doc });
      if (d.url) toast((await copy(d.url)) ? msg : 'Link: ' + d.url); else toast(msg);
      setBusy(null); return d;
    } catch (er) { toast(er.message); setBusy(null); return null; }
  };
  const canVoid = account && (account.role === 'owner' || e.createdBy?.email === account.email);
  const st = ENV_STATUS[e.status] || ENV_STATUS.sent;
  const allSigned = e.signers.every((x) => x.status === 'signed');
  const tx = e.txId ? (s.transactions || []).find((t) => t.id === e.txId) : null;
  const c = e.contactId ? s.contacts.find((x) => x.id === e.contactId) : null;
  const target = e.fileTo && !e.docId ? (s.transactions || []).find((t) => t.id === e.fileTo.txId) : null;
  return (
    <div className="env-row" id={'env-' + e.id}>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <b className="grow ellipsis" style={{ minWidth: 0 }}>{e.name}</b>
        <span className={'pill xs ' + st.tone}>{st.label}</span>
      </div>
      <div className="sub-line">
        {context && c && <><a href={'#person-' + c.id}>{fullName(c)}</a> · </>}
        {context && tx && <><a href={'#tx-' + tx.id}><Icon name="folder" size={11} /> {tx.name}</a> · </>}
        Sent by {e.createdBy?.name} · {stamp(e.createdAt)}{e.completedAt ? ' · completed ' + stamp(e.completedAt) : ''}
      </div>
      <div className="env-signers">{e.signers.map((x, i) => (
        <div key={x.id} className="env-signer">
          <span className="ep-dot" style={{ '--c': SIGNER_COLORS[i % SIGNER_COLORS.length] }} />
          <span className="grow ellipsis">{x.name} <span className="dim">· {x.role || 'Signer'}</span></span>
          <span className={'env-st ' + x.status}>{SIGNER_STATUS[x.status]}{x.signedAt ? ' ' + stamp(x.signedAt) : x.viewedAt ? ' ' + stamp(x.lastViewAt || x.viewedAt) : ''}</span>
          {e.status === 'sent' && x.status !== 'signed' && (
            <span className="env-acts">
              {!e.emailed && <button className="btn xs" disabled={busy === x.id} onClick={() => act(x.id, 'link', { envId: e.id, signerId: x.id }, 'Signing link copied')}><Icon name="copy" size={12} />Link</button>}
              {e.emailed && x.status !== 'queued' && <button className="btn xs" disabled={busy === x.id + 'm'} onClick={() => act(x.id + 'm', 'remind', { envId: e.id, signerId: x.id }, 'Reminder sent')}><Icon name="mail" size={12} />Remind</button>}
            </span>
          )}
        </div>
      ))}</div>
      {e.status === 'declined' && <div className="review-note rejected">{e.signers.find((x) => x.status === 'declined')?.name} declined: {e.signers.find((x) => x.status === 'declined')?.declineReason}</div>}
      {e.status === 'voided' && <div className="review-note voided">Voided: {e.voidReason}</div>}
      {e.status === 'sent' && target && <div className="dim env-note"><Icon name="folder" size={12} /> Will be filed in {target.name} when everyone signs</div>}
      <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
        {e.status === 'completed' && <a className="btn sm" href={`/api/esign/file?envId=${e.id}`} target="_blank" rel="noopener"><Icon name="eye" size={13} />Signed copy</a>}
        {e.status === 'completed' && e.cert && <a className="btn sm" href={`/api/esign/file?envId=${e.id}&which=certificate`} target="_blank" rel="noopener">Certificate</a>}
        <a className="btn sm ghost" href={'#signatures-' + e.id}><Icon name="info" size={13} />Details</a>
        {e.status === 'completed' && !e.docId && !e.noFile && !filing && <button className="btn sm primary" onClick={() => setFiling(true)}><Icon name="folder" size={13} />File in a transaction</button>}
        {e.status === 'completed' && e.docId && tx && context && <a className="btn sm ghost" href={'#tx-' + tx.id}><Icon name="folder" size={13} />Filed in {tx.name}</a>}
        {e.status === 'sent' && allSigned && <button className="btn sm primary" disabled={busy === e.id} onClick={() => act(e.id, 'finalize', { envId: e.id }, 'Signed copy ready')}>Finish signed copy</button>}
        {e.status === 'sent' && canVoid && !voiding && <button className="btn sm" onClick={() => open({ kind: 'esign', envId: e.id })} title="Fix the document, signers or fields and send a new request (this one is voided)"><Icon name="edit" size={13} />Correct</button>}
        {e.status === 'sent' && canVoid && !voiding && <button className="btn sm ghost" onClick={() => { setVoiding(true); setReason(''); }}>Void</button>}
      </div>
      {filing && <FileToPicker contactId={e.contactId} onCancel={() => setFiling(false)} onPick={async (txId, item) => { if (await act(e.id, 'file-to', { envId: e.id, txId, item }, 'Filed — it’s waiting in the review queue')) setFiling(false); }} busy={busy === e.id} />}
      {voiding && (
        <div className="row" style={{ gap: 6, marginTop: 6 }}>
          <input className="input sm grow" aria-label="Reason for voiding" placeholder="Reason (signers will see it)" value={reason} onChange={(ev) => setReason(ev.target.value)} autoFocus />
          <button className="btn sm danger" disabled={!reason.trim() || busy === e.id} onClick={async () => { await act(e.id, 'void', { envId: e.id, reason: reason.trim() }, 'Voided — the links no longer work'); setVoiding(false); }}>Void</button>
          <button className="btn sm ghost" onClick={() => setVoiding(false)}>Cancel</button>
        </div>
      )}
    </div>
  );
}

// Pick a transaction file and checklist item for a signed copy.
export function FileToPicker({ contactId, txId: tx0, item: item0, onPick, onCancel, busy, inline }) {
  const { s } = useApp();
  const open = (s.transactions || []).filter((t) => t.status !== 'Cancelled').sort((a, b) => (b.contactId === contactId) - (a.contactId === contactId) || b.created.localeCompare(a.created));
  const [txId, setTxId] = useState(tx0 || open.find((t) => contactId && t.contactId === contactId)?.id || '');
  const tx = open.find((t) => t.id === txId);
  const [item, setItem] = useState(item0 || 'other');
  useEffect(() => { if (!tx0) setItem('other'); }, [txId]);
  const items = tx ? TX_TYPES[tx.type]?.items || [] : [];
  useEffect(() => { if (inline) onPick(txId, item); }, [txId, item]);
  return (
    <div className={'file-to' + (inline ? ' inline' : '')}>
      <select className="input sm" aria-label="Transaction" value={txId} onChange={(e) => setTxId(e.target.value)}><option value="">{inline ? 'Don’t file it yet' : 'Pick a transaction…'}</option>{open.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      {tx && <select className="input sm" aria-label="Checklist item" value={item} onChange={(e) => setItem(e.target.value)}>{items.map((i) => <option key={i.key} value={i.key}>{i.name}</option>)}<option value="other">Other documents</option></select>}
      {!inline && <><button className="btn sm primary" disabled={!txId || busy} onClick={() => onPick(txId, item)}>File it</button><button className="btn sm ghost" onClick={onCancel}>Cancel</button></>}
    </div>
  );
}

// The Signatures card on a transaction file.
export function Signatures({ tx }) {
  const { s, open } = useApp();
  const envs = (s.envelopes || []).filter((e) => e.txId === tx.id || e.fileTo?.txId === tx.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="panel">
      <div className="scard-h"><Icon name="edit" size={15} /><span className="grow">Signings</span><button className="btn xs" id="tx-new-sign" onClick={() => open({ kind: 'esign-new', txId: tx.id })}><Icon name="plus" size={12} />Request signatures</button></div>
      {envs.length ? <div className="list">{envs.map((e) => <EnvelopeRow key={e.id} e={e} />)}</div> : <div className="scard-empty">No signing requests yet.</div>}
    </div>
  );
}

/* ================= verify a signed PDF ================= */
export function VerifyPdf() {
  const { toast } = useApp();
  const ref = useRef(null);
  const [res, setRes] = useState(null);
  const check = async (file) => {
    try {
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))).map((b) => b.toString(16).padStart(2, '0')).join('');
      const d = await esignApi('verify', { hash });
      setRes({ file: file.name, match: d.match });
    } catch (e) { toast(e.message); }
  };
  return (
    <>
      <button className="btn" onClick={() => ref.current?.click()} title="Check that a signed PDF hasn't been changed"><Icon name="lock" size={14} />Verify signed PDF</button>
      <input ref={ref} type="file" hidden accept=".pdf" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) check(f); }} />
      {res && (
        <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && setRes(null)}>
          <div className="modal" role="dialog" aria-label="Verification result">
            <div className="modal-h"><span className="modal-ic"><Icon name="lock" size={18} /></span><h3>{res.match ? 'Verified' : 'No match'}</h3><button className="icon-btn" onClick={() => setRes(null)} aria-label="Close"><Icon name="x" /></button></div>
            <div className="modal-b" style={{ display: 'block' }}>
              {res.match ? (<>
                <p><b>{res.file}</b> exactly matches the {res.match.which === 'final' ? 'completed signed copy' : 'original sent for signature'} of <b>{res.match.name}</b> ({res.match.txName}).</p>
                <p className="dim">It hasn’t been changed since {res.match.which === 'final' ? 'it was completed ' + stamp(res.match.completedAt) : 'it was sent'}. Signed by {res.match.signers.map((x) => x.name).join(', ')}.</p>
                <a className="btn sm" href={'#tx-' + res.match.txId} onClick={() => setRes(null)}>Open transaction</a>
              </>) : <p>This file doesn’t match any document signed in Groundwork. If it’s supposed to be a signed copy, it may have been changed, re-saved or printed after signing.</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
