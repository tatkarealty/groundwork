// The Signatures tab: every signing request in one place, and where new ones start.
import { useApp, go, contactOf } from './ctx.js';
import { Icon, Modal, Field } from './ui.jsx';
import { fullName } from './lib.js';
import { EnvelopeRow, FileToPicker, VerifyPdf, isPdf } from './esign.jsx';

const { useState, useRef } = React;

const TABS = [
  ['waiting', 'Waiting on others', (e) => e.status === 'sent' || e.status === 'finalizing'],
  ['tofile', 'Needs filing', (e) => e.status === 'completed' && !e.docId],
  ['completed', 'Completed', (e) => e.status === 'completed'],
  ['closed', 'Voided & declined', (e) => e.status === 'voided' || e.status === 'declined'],
  ['all', 'All', () => true],
];

export function Signatures() {
  const { s, open } = useApp();
  const [tab, setTab] = useState('waiting');
  const [q, setQ] = useState('');
  const all = (s.envelopes || []).slice().sort((a, b) => (b.completedAt || b.createdAt).localeCompare(a.completedAt || a.createdAt));
  const needle = q.trim().toLowerCase();
  const match = (e) => {
    if (!needle) return true;
    const c = contactOf(s, e.contactId);
    const tx = (s.transactions || []).find((t) => t.id === e.txId);
    return [e.name, e.fileName, c && fullName(c), tx?.name, ...e.signers.flatMap((x) => [x.name, x.email])].some((v) => String(v || '').toLowerCase().includes(needle));
  };
  const test = TABS.find((t) => t[0] === tab)[2];
  const list = all.filter(test).filter(match);
  return (
    <div className="sig-page">
      <div className="page-head">
        <div>
          <h1>Signatures</h1>
          <div className="dim">Send any PDF for e-signature, track who has signed, and file the signed copy in a transaction.</div>
        </div>
        <span className="grow" />
        <VerifyPdf />
        <button className="btn primary" id="sig-new" onClick={() => open({ kind: 'esign-new' })}><Icon name="plus" />New signing request</button>
      </div>
      <div className="toolbar">
        <div className="seg">{TABS.map(([k, label, f]) => { const n = all.filter(f).length; return <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)} id={'sig-tab-' + k}>{label}{k !== 'all' && n > 0 && <span className={'num ' + (k === 'tofile' ? 'badge-n' : 'dim')}> {n}</span>}</button>; })}</div>
        <span className="grow" />
        <input className="input" style={{ maxWidth: 260 }} placeholder="Search name, signer, client…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search signing requests" />
      </div>
      <div className="panel">
        {list.length ? <div className="list">{list.map((e) => <EnvelopeRow key={e.id} e={e} context />)}</div> : (
          <div className="empty big">
            {all.length ? (needle ? 'Nothing matches that search.' : { waiting: 'Nobody is waiting to sign.', tofile: 'Every signed copy has been filed.', completed: 'No completed requests yet.', closed: 'Nothing voided or declined.' }[tab] || 'Nothing here.') : <>No signing requests yet. <button className="linkish" onClick={() => open({ kind: 'esign-new' })}>Send your first one</button></>}
          </div>
        )}
      </div>
    </div>
  );
}

// Step one of a new request: pick the PDF, the client, and where the signed copy should go.
export function NewSignRequest({ txId, contactId, onClose }) {
  const { s, open, toast } = useApp();
  const tx0 = txId ? (s.transactions || []).find((t) => t.id === txId) : null;
  const [mode, setMode] = useState('upload');
  const [file, setFile] = useState(null);
  const [drag, setDrag] = useState(false);
  const [client, setClient] = useState(contactId || tx0?.contactId || '');
  const [fileTo, setFileTo] = useState(tx0 ? { txId: tx0.id, item: 'other' } : null);
  const [srcTx, setSrcTx] = useState(tx0?.id || '');
  const [srcDoc, setSrcDoc] = useState('');
  const ref = useRef(null);
  const txs = (s.transactions || []).filter((t) => t.status !== 'Cancelled');
  const docs = (s.docs || []).filter((d) => d.txId === srcTx && isPdf(d.versions.at(-1)) && !d.versions.at(-1)?.signed);
  const pick = (f) => { if (!f) return; if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { toast('Pick a PDF'); return; } if (f.size > 50 * 1024 * 1024) { toast('PDFs up to 50 MB'); return; } setFile(f); };
  const ok = mode === 'upload' ? !!file : !!srcDoc;
  const go2 = () => {
    if (!ok) return;
    onClose();
    if (mode === 'upload') setTimeout(() => open({ kind: 'esign', draft: file, contactId: client || undefined, txId: fileTo?.txId, fileTo: fileTo?.txId ? fileTo : undefined }), 0);
    else setTimeout(() => open({ kind: 'esign', txId: srcTx, docId: srcDoc }), 0);
  };
  return (
    <Modal title="New signing request" icon="edit" wide onClose={onClose}
      footer={<><span className="grow" /><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" id="sig-continue" disabled={!ok} onClick={go2}>Next: add signers & fields</button></>}>
      <div className="modal-b nsr" style={{ display: 'block' }}>
        <div className="seg nsr-mode">
          <button className={mode === 'upload' ? 'on' : ''} onClick={() => setMode('upload')}>Upload a PDF</button>
          <button className={mode === 'doc' ? 'on' : ''} onClick={() => setMode('doc')} id="nsr-from-tx">From a transaction file</button>
        </div>
        {mode === 'upload' ? (<>
          <div className={'dropzone' + (drag ? ' over' : '') + (file ? ' has' : '')} onClick={() => ref.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}>
            <Icon name={file ? 'check' : 'upload'} size={22} />
            {file ? <><b>{file.name}</b><span className="dim">{file.size < 1048576 ? Math.max(1, Math.round(file.size / 1024)) + ' KB' : (file.size / 1048576).toFixed(1) + ' MB'} · click to pick a different PDF</span></> : <><b>Drop a PDF here or click to choose</b><span className="dim">Up to 50 MB</span></>}
            <input ref={ref} id="nsr-file" type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <div className="nsr-grid">
            <Field label="Client (optional)"><select id="nsr-client" className="input" value={client} onChange={(e) => setClient(e.target.value)}><option value="">No client</option>{[...s.contacts].filter((c) => c.stage !== 'Trash').sort((a, b) => fullName(a).localeCompare(fullName(b))).map((c) => <option key={c.id} value={c.id}>{fullName(c)}</option>)}</select></Field>
            <label className="field"><span>When everyone signs, file it in</span><FileToPicker inline contactId={client} txId={fileTo?.txId} item={fileTo?.item} onPick={(t, i) => setFileTo(t ? { txId: t, item: i } : null)} /></label>
          </div>
          <div className="dim" style={{ fontSize: 12.5 }}>The client's details and their spouse are filled in as signers. Signed copies that aren't filed now wait under <b>Needs filing</b>.</div>
        </>) : (
          <div className="nsr-grid">
            <Field label="Transaction"><select id="nsr-tx" className="input" value={srcTx} onChange={(e) => { setSrcTx(e.target.value); setSrcDoc(''); }}><option value="">Pick a transaction…</option>{txs.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
            <Field label="Document"><select id="nsr-doc" className="input" value={srcDoc} onChange={(e) => setSrcDoc(e.target.value)} disabled={!srcTx}><option value="">{srcTx ? (docs.length ? 'Pick a PDF…' : 'No unsigned PDFs in this file') : '—'}</option>{docs.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.versions.at(-1).fileName}</option>)}</select></Field>
            <div className="dim full" style={{ fontSize: 12.5 }}>The signed copy goes back into the same checklist item when everyone signs.</div>
          </div>
        )}
      </div>
    </Modal>
  );
}
