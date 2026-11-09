// Groundwork e-sign, sender side: place fields on a PDF, send it, and track signatures.
import { useApp, relInfo } from './ctx.js';
import { Icon } from './ui.jsx';
import { fullName, stamp } from './lib.js';
import { FIELD_TYPES, SIGNER_COLORS, ENV_STATUS, SIGNER_STATUS, MAX_SIGNERS } from './esigndata.js';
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
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
let seq = 0; const cid = (p) => p + (++seq) + Math.random().toString(36).slice(2, 6);
const TOOL_ICON = { signature: 'edit', initials: 'text', date: 'cal', name: 'user', text: 'note', checkbox: 'check' };
const CO_ROLE = { buyer: 'Co-buyer', listing: 'Co-seller', lease: 'Co-tenant', comsale: 'Co-buyer', comlease: 'Co-tenant' };
const ROLE_FOR = { buyer: 'Buyer', listing: 'Seller', lease: 'Tenant', comsale: 'Buyer', comlease: 'Tenant' };

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/* ================= prepare & send ================= */
let clip = null; // copied fields, kept while the app is open so they can be pasted into another request
// Uploads a PDF to the sender's drafts folder (for requests started from the Signatures tab).
export async function uploadDraft(file) {
  const u = await esignApi('upload', { fileName: file.name, size: file.size, type: file.type || 'application/pdf' });
  const form = new FormData(); form.append('cacheControl', '3600'); form.append('', file);
  const put = await fetch(u.uploadUrl, { method: 'PUT', body: form, headers: { 'x-upsert': 'false' } });
  if (!put.ok) throw new Error('The PDF couldn’t be uploaded. Check your connection and try again.');
  return u.path;
}

// Sources: a transaction document (doc), a PDF picked from the computer (draft), or an earlier request (env).
export function SendForSignature({ tx: txIn, doc, onClose, from, draft, contactId, fileTo }) {
  const { s, dispatch, toast, account } = useApp();
  const tx = txIn || { type: 'buyer', parties: [] };
  const [vIndex, setVIndex] = useState(doc ? doc.versions.length - 1 : 0);
  const [src, setSrc] = useState(() => (doc ? { kind: 'doc' } : draft ? { kind: 'draft', file: draft, path: null } : { kind: 'env', envId: from.id, fileName: from.fileName }));
  const pathP = useRef(null);
  const srcName = src.kind === 'doc' ? doc.versions[vIndex]?.fileName : src.kind === 'draft' ? src.file.name : src.fileName;
  const contact = s.contacts.find((c) => c.id === (contactId || from?.contactId || txIn?.contactId));
  // Spouse / partner on the client's profile (with an email) signs alongside them by default.
  const coSigners = (contact?.relationships || []).filter((r) => ['Spouse', 'Partner'].includes(r.type)).map((r) => relInfo(s, r)).filter((r) => r.email).map((r) => ({ name: r.name, email: r.email, role: CO_ROLE[tx.type] || 'Co-signer' }));
  const others = (contact?.relationships || []).filter((r) => !['Spouse', 'Partner'].includes(r.type)).map((r) => ({ ...relInfo(s, r), role: r.type })).filter((r) => r.email);
  const seen = new Set();
  const suggestions = [
    contact && { name: fullName(contact), email: contact.emails?.[0]?.v || '', role: ROLE_FOR[tx.type] || 'Client' },
    ...coSigners, ...others,
    ...(tx.parties || []).filter((p) => p.email).map((p) => ({ name: p.name, email: p.email, role: p.role })),
    account && { name: account.name, email: account.email, role: 'Agent' },
  ].filter(Boolean).filter((g) => { const k = (g.email || g.name).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  // Correcting a request that's already out: start from its signers and fields.
  const fromMap = useRef(null);
  if (from && !fromMap.current) fromMap.current = Object.fromEntries(from.signers.map((x) => [x.id, cid('r')]));
  const [signers, setSigners] = useState(() => {
    if (from) return from.signers.map((x) => ({ id: fromMap.current[x.id], name: x.name, email: x.email, role: x.role || '' }));
    const first = contact ? [suggestions[0], ...suggestions.filter((g) => coSigners.some((x) => x.email === g.email))] : [];
    return first.length ? first.map((g) => ({ id: cid('r'), ...g })) : [{ id: cid('r'), name: '', email: '', role: ROLE_FOR[tx.type] || '' }];
  });
  const [active, setActive] = useState(() => signers[0].id);
  const [fields, setFields] = useState(() => (from ? from.fields.map((f) => ({ id: cid('f'), signerId: fromMap.current[f.signerId], type: f.type, page: f.page, x: f.x, y: f.y, w: f.w, h: f.h, required: f.required })) : []));
  const [placing, setPlacing] = useState(null);
  const [ghost, setGhost] = useState(null);
  const [sel, setSel] = useState([]);
  const selected = sel.length === 1 ? sel[0] : null;
  const setSelected = (id) => setSel(id ? [id] : []);
  const lastPt = useRef(null);
  const fileRef = useRef(null);
  const [replacing, setReplacing] = useState(false);
  const [pages, setPages] = useState(null);
  const [error, setError] = useState('');
  const [name, setName] = useState(from?.name || doc?.name || String(srcName || '').replace(/\.pdf$/i, ''));
  const [message, setMessage] = useState(from?.message || '');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const viewer = useRef(null);

  // A picked PDF starts uploading right away, while you place fields.
  useEffect(() => {
    if (src.kind !== 'draft' || src.path) return;
    const file = src.file;
    pathP.current = uploadDraft(file).then((path) => { setSrc((x) => (x.kind === 'draft' && x.file === file ? { ...x, path } : x)); return path; });
    pathP.current.catch((e) => toast(e.message));
  }, [src.kind === 'draft' ? src.file : null]);

  useEffect(() => {
    let dead = false;
    setPages(null); setError('');
    (async () => {
      try {
        const lib = await loadPdfJs();
        let bytes;
        if (src.kind === 'draft') bytes = await src.file.arrayBuffer();
        else {
          const r = await fetch(src.kind === 'doc' ? `/api/docs/file?docId=${doc.id}&v=${vIndex}` : `/api/esign/file?envId=${src.envId}&which=original`, { credentials: 'same-origin' });
          if (!r.ok) throw new Error('The document didn’t load.');
          bytes = await r.arrayBuffer();
        }
        const pdf = await lib.getDocument({ data: bytes, isEvalSupported: false }).promise;
        const out = [];
        for (let i = 1; i <= pdf.numPages; i++) { const pg = await pdf.getPage(i); const v = pg.getViewport({ scale: 1 }); out.push({ pg, w: v.width, h: v.height }); }
        if (dead) return;
        setPages(out);
        // After replacing the document, keep every field that still has a page to sit on.
        setFields((fs) => { const keep = fs.filter((f) => f.page < out.length); if (keep.length < fs.length) toast(`${fs.length - keep.length} field${fs.length - keep.length === 1 ? ' was' : 's were'} on pages the new document doesn’t have and ${fs.length - keep.length === 1 ? 'was' : 'were'} removed`); return keep; });
      } catch (e) { if (!dead) setError(e.message || 'The document didn’t load.'); }
    })();
    return () => { dead = true; };
  }, [vIndex, src.kind === 'draft' ? src.file : src.kind]);

  // Swap in a new PDF (uploaded as a new version of this document) and keep the fields where they are.
  const replaceDoc = async (file) => {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') { toast('Pick a PDF'); return; }
    if (src.kind !== 'doc') { setSrc({ kind: 'draft', file, path: null }); toast('Document replaced — your fields stayed in place'); return; }
    setReplacing(true);
    try {
      const post = async (path, body) => { const r = await fetch('/api/docs/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Upload failed. Try again.'); return d; };
      const u = await post('upload', { txId: tx.id, item: doc.item, docId: doc.id, fileName: file.name, size: file.size, type: 'application/pdf' });
      const form = new FormData(); form.append('cacheControl', '3600'); form.append('', file);
      const put = await fetch(u.uploadUrl, { method: 'PUT', body: form, headers: { 'x-upsert': 'false' } });
      if (!put.ok) throw new Error('The file couldn’t be uploaded. Check your connection and try again.');
      const { doc: next } = await post('commit', { txId: tx.id, docId: doc.id, path: u.path, item: doc.item, fileName: file.name, size: file.size, type: 'application/pdf', name: doc.name });
      dispatch({ type: 'doc/merge', doc: next });
      setVIndex(next.versions.length - 1);
      toast('Document replaced — your fields stayed in place');
    } catch (e) { toast(e.message); }
    setReplacing(false);
  };

  /* ---- copy, paste, duplicate ---- */
  const clamp = (v, size) => Math.min(Math.max(v, 0), 1 - size);
  const copySel = () => { const list = fields.filter((f) => sel.includes(f.id)); if (!list.length) return false; clip = list.map(({ id, ...f }) => f); toast(list.length === 1 ? 'Field copied' : `${list.length} fields copied`); return true; };
  const pasteClip = (at) => {
    if (!clip?.length || !pages) return;
    const minX = Math.min(...clip.map((f) => f.x)), minY = Math.min(...clip.map((f) => f.y));
    const pt = at === undefined ? lastPt.current : at;
    const made = clip.map((f) => {
      const page = Math.min(pt ? pt.page : f.page, pages.length - 1);
      const x = pt ? pt.fx + (f.x - minX) : f.x + 0.02, y = pt ? pt.fy + (f.y - minY) : f.y + 0.015;
      return { ...f, id: cid('f'), page, x: clamp(x, f.w), y: clamp(y, f.h), signerId: signers.some((g) => g.id === f.signerId) ? f.signerId : active };
    });
    setFields((fs) => [...fs, ...made]); setSel(made.map((f) => f.id));
  };
  const duplicate = () => { const list = fields.filter((f) => sel.includes(f.id)); if (!list.length) return; const keep = clip; clip = list.map(({ id, ...f }) => f); pasteClip(null); clip = keep; };
  const toEveryPage = () => {
    const list = fields.filter((f) => sel.includes(f.id));
    if (!list.length || !pages) return;
    const made = [];
    for (const f of list) for (let p = 0; p < pages.length; p++) {
      if (p === f.page || fields.some((x) => x.page === p && x.type === f.type && x.signerId === f.signerId && Math.abs(x.x - f.x) < 0.01 && Math.abs(x.y - f.y) < 0.01)) continue;
      made.push({ ...f, id: cid('f'), page: p });
    }
    setFields((fs) => [...fs, ...made]);
    toast(made.length ? `Added to ${made.length} more page${made.length === 1 ? '' : 's'}` : 'Already on every page');
  };
  const removeSel = () => { setFields((fs) => fs.filter((f) => !sel.includes(f.id))); setSel([]); };

  useEffect(() => {
    const k = (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
      if (e.key === 'Escape') { if (placing) setPlacing(null); else if (sel.length) setSel([]); }
      if (typing) return;
      const mod = e.metaKey || e.ctrlKey;
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel.length) { e.preventDefault(); removeSel(); }
      else if (mod && e.key.toLowerCase() === 'c' && sel.length) { e.preventDefault(); copySel(); }
      else if (mod && e.key.toLowerCase() === 'v' && clip?.length) { e.preventDefault(); pasteClip(); }
      else if (mod && e.key.toLowerCase() === 'd' && sel.length) { e.preventDefault(); duplicate(); }
      else if (sel.length && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const st = e.shiftKey ? 0.01 : 0.0015, dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0;
        setFields((fs) => fs.map((f) => (sel.includes(f.id) ? { ...f, x: clamp(f.x + dx, f.w), y: clamp(f.y + dy, f.h) } : f)));
      }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });

  const color = (sid) => SIGNER_COLORS[Math.max(0, signers.findIndex((x) => x.id === sid)) % SIGNER_COLORS.length];
  const addSigner = (sug) => {
    if (signers.length >= MAX_SIGNERS) return;
    const n = { id: cid('r'), name: sug?.name || '', email: sug?.email || '', role: sug?.role || '' };
    setSigners([...signers, n]); setActive(n.id);
  };
  const removeSigner = (id) => {
    if (signers.length === 1) return;
    const rest = signers.filter((x) => x.id !== id);
    setSigners(rest); setFields(fields.filter((f) => f.signerId !== id)); if (active === id) setActive(rest[0].id);
  };
  const setSigner = (id, k, v) => setSigners(signers.map((x) => (x.id === id ? { ...x, [k]: v } : x)));

  const dropAt = (pi, el, clientX, clientY, type) => {
    const box = el.getBoundingClientRect();
    const pg = pages[pi], t = FIELD_TYPES[type];
    const w = t.w / pg.w, h = t.h / pg.h;
    const fx = (clientX - box.left) / box.width, fy = (clientY - box.top) / box.height;
    const f = { id: cid('f'), signerId: active, type, page: pi, w, h, x: Math.min(Math.max(fx - w / 2, 0), 1 - w), y: Math.min(Math.max(fy - h / 2, 0), 1 - h), required: type !== 'checkbox' };
    setFields((fs) => [...fs, f]); setSelected(f.id);
  };
  const place = (pi, e) => {
    if (!placing) { setSelected(null); return; }
    dropAt(pi, e.currentTarget, e.clientX, e.clientY, placing);
    if (!e.shiftKey) setPlacing(null);
  };
  // Drag a field from the palette onto a page. A plain click still switches to click-to-place.
  const startDrag = (type, e) => {
    if (!pages || e.button > 0) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY;
    let moved = false;
    const pageEl = viewer.current?.querySelector('.ep-page');
    const k = pageEl ? pageEl.clientWidth / pages[0].w : 1;
    const t = FIELD_TYPES[type];
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      moved = true;
      setGhost({ type, x: ev.clientX, y: ev.clientY, w: t.w * k, h: t.h * k });
      const v = viewer.current?.getBoundingClientRect();
      if (v && ev.clientX > v.left) { if (ev.clientY > v.bottom - 50) viewer.current.scrollTop += 22; else if (ev.clientY < v.top + 50) viewer.current.scrollTop -= 22; }
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      setGhost(null);
      if (!moved) { setPlacing((p) => (p === type ? null : type)); return; }
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.ep-page');
      if (el) { dropAt(Number(el.dataset.page), el, ev.clientX, ev.clientY, type); setPlacing(null); }
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const drag = (f, e, mode) => {
    e.stopPropagation(); e.preventDefault();
    // Shift / Cmd / Ctrl-click adds to the selection (to copy several at once).
    if (mode === 'move' && (e.shiftKey || e.metaKey || e.ctrlKey)) { setSel((x) => (x.includes(f.id) ? x.filter((y) => y !== f.id) : [...x, f.id])); return; }
    if (!sel.includes(f.id)) setSelected(f.id);
    const box = e.currentTarget.closest('.ep-page').getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY, o = { ...f };
    const move = (ev) => {
      const dx = (ev.clientX - sx) / box.width, dy = (ev.clientY - sy) / box.height;
      setFields((fs) => fs.map((x) => {
        if (x.id !== f.id) return x;
        if (mode === 'resize') { const w = Math.min(Math.max(o.w + dx, 0.01), 1 - o.x), h = Math.min(Math.max(o.h + dy, 0.008), 1 - o.y); return { ...x, w, h }; }
        return { ...x, x: Math.min(Math.max(o.x + dx, 0), 1 - o.w), y: Math.min(Math.max(o.y + dy, 0), 1 - o.h) };
      }));
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };

  const problems = [];
  signers.forEach((x, i) => {
    const label = x.name.trim() || `Signer ${i + 1}`;
    if (!x.name.trim()) problems.push(`Signer ${i + 1} needs a name`);
    if (!EMAIL.test(x.email.trim())) problems.push(`${label} needs a valid email`);
    if (!fields.some((f) => f.signerId === x.id && !FIELD_TYPES[f.type].auto)) problems.push(`Add a signature or field for ${label}`);
  });
  if (new Set(signers.map((x) => x.email.trim().toLowerCase())).size !== signers.length) problems.push('Each signer needs their own email');

  const send = async () => {
    if (problems.length) return;
    setSending(true);
    try {
      const source = src.kind === 'doc' ? { txId: txIn.id, docId: doc.id, v: vIndex }
        : src.kind === 'draft' ? { draftPath: src.path || (await pathP.current), fileName: src.file.name, txId: txIn?.id, fileTo: fileTo || from?.fileTo || undefined }
        : { fromEnv: src.envId, fileName: src.fileName, txId: from?.txId || undefined, fileTo: from?.fileTo || undefined };
      const d = await esignApi('create', { ...source, contactId: contact?.id || undefined, replaces: from?.id, name: name.trim(), message: message.trim(), signers: signers.map((x) => ({ ...x, name: x.name.trim(), email: x.email.trim() })), fields: fields.map(({ id, ...f }) => f) });
      dispatch({ type: 'env/merge', envelope: d.envelope });
      if (d.doc) dispatch({ type: 'doc/merge', doc: d.doc });
      setResult(d);
      if (d.replaced) dispatch({ type: 'env/merge', envelope: d.replaced });
      toast(d.emailed ? 'Sent — signers were emailed' : 'Ready — copy each signing link');
    } catch (e) { toast(e.message); }
    setSending(false);
  };

  if (result) {
    return (
      <div className="ep-shell">
        <div className="ep-top"><Icon name="edit" size={16} /><b className="grow">Sent for signature</b><button className="btn" onClick={onClose}>Done</button></div>
        <div className="ep-done panel">
          <div className="ep-done-ic"><Icon name="check" size={26} stroke={2.6} /></div>
          <h2>{result.emailed ? 'Signers have been emailed' : 'Send each signer their link'}</h2>
          {result.replaced && <p className="dim">The earlier request was voided, so its links no longer work.</p>}
          <p className="dim">{result.emailed ? 'Each signer got their own private link. You can also copy a link below and text it.' : 'Email isn’t set up yet, so copy each link and send it by text or email. Each link only works for that person.'}</p>
          <div className="list">{result.envelope.signers.map((x) => { const l = result.links.find((k) => k.signerId === x.id); return (
            <div className="li" key={x.id}><div className="grow" style={{ minWidth: 0 }}><b>{x.name}</b> <span className="dim">· {x.role || 'Signer'} · {x.email}</span><div className="ep-link dim ellipsis">{l.url}</div></div>
              <button className="btn sm" onClick={async () => toast((await copy(l.url)) ? 'Link copied' : 'Copy failed — select the link and copy it')}><Icon name="copy" size={14} />Copy link</button></div>); })}</div>
          <p className="dim" style={{ fontSize: 12.5 }}>When everyone signs, the signed copy with its Certificate of Completion is added to this checklist item and goes into your review queue.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="ep-shell" role="dialog" aria-label="Send for signature">
      <div className="ep-top">
        <Icon name="edit" size={16} />
        <b>{from ? 'Correct and resend' : 'Send for signature'}</b>
        <span className="dim ellipsis grow">{doc ? doc.name + ' · ' : ''}{srcName}{src.kind === 'draft' && !src.path ? ' · uploading…' : ''}</span>
        <button className="btn" id="esign-replace" disabled={replacing || !pages} onClick={() => fileRef.current?.click()} title="Upload a new PDF and keep the fields where they are"><Icon name="upload" size={14} />{replacing ? 'Replacing…' : 'Replace document'}</button>
        <input ref={fileRef} type="file" hidden accept=".pdf" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) replaceDoc(f); }} />
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" id="esign-send" disabled={!!problems.length || sending || !pages} title={problems[0] || ''} onClick={send}>{sending ? 'Sending…' : 'Send'}</button>
      </div>
      <div className="ep-body">
        <aside className="ep-side">
          <div className="ep-sec">
            <div className="ep-h">Signers</div>
            {signers.map((x, i) => (
              <div key={x.id} className={'ep-signer' + (active === x.id ? ' on' : '')} onClick={() => setActive(x.id)} style={{ '--c': color(x.id) }}>
                <span className="ep-dot" />
                <div className="grow ep-signer-f">
                  <input className="input sm" aria-label={`Signer ${i + 1} name`} placeholder="Full name" value={x.name} onChange={(e) => setSigner(x.id, 'name', e.target.value)} />
                  <input className="input sm" aria-label={`Signer ${i + 1} email`} placeholder="Email" type="email" value={x.email} onChange={(e) => setSigner(x.id, 'email', e.target.value)} />
                  <input className="input sm" aria-label={`Signer ${i + 1} role`} placeholder="Role (Buyer, Seller…)" value={x.role} onChange={(e) => setSigner(x.id, 'role', e.target.value)} />
                </div>
                {signers.length > 1 && <button className="icon-btn xs" aria-label={'Remove ' + (x.name || 'signer')} onClick={(e) => { e.stopPropagation(); removeSigner(x.id); }}><Icon name="x" size={12} /></button>}
              </div>
            ))}
            <div className="ep-add">
              {suggestions.filter((g) => !signers.some((x) => x.email && x.email.toLowerCase() === g.email.toLowerCase())).slice(0, 4).map((g, i) => <button key={i} className="chip" onClick={() => addSigner(g)}><Icon name="plus" size={12} />{g.name.split(' ')[0]} <span className="dim">· {g.role}</span></button>)}
              <button className="chip" onClick={() => addSigner()}><Icon name="plus" size={12} />Someone else</button>
            </div>
          </div>
          <div className="ep-sec">
            <div className="ep-h">Fields for <span style={{ color: color(active) }}>{signers.find((x) => x.id === active)?.name || 'this signer'}</span></div>
            <div className="ep-tools" style={{ '--c': color(active) }}>{Object.entries(FIELD_TYPES).map(([k, t]) => (
              <button key={k} className={'ep-tool' + (placing === k ? ' on' : '')} data-field={k} onPointerDown={(e) => startDrag(k, e)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPlacing(placing === k ? null : k); } }} title="Drag onto the document, or click then click the page"><span className="ep-grip" aria-hidden="true">⋮⋮</span><Icon name={TOOL_ICON[k]} size={14} />{t.label}</button>
            ))}</div>
            <div className="dim ep-tip">{placing ? 'Click on the page to place it. Hold Shift to place several. Esc to stop.' : <>Drag a field onto the document. Drag to move, drag the corner to resize. Shift-click to select several. <b>⌘/Ctrl C</b> copy, <b>⌘/Ctrl V</b> paste where your mouse is, <b>⌘/Ctrl D</b> duplicate, arrows nudge, Delete removes.</>}</div>
            {clip?.length > 0 && !sel.length && <button className="btn sm" style={{ marginTop: 8 }} onClick={() => pasteClip(null)}><Icon name="copy" size={13} />Paste {clip.length === 1 ? 'field' : clip.length + ' fields'}</button>}
          </div>
          {sel.length > 0 && (() => { const list = fields.filter((x) => sel.includes(x.id)); if (!list.length) return null; const f = list[0]; return (
            <div className="ep-sec">
              <div className="ep-h">{list.length === 1 ? 'Selected field' : `${list.length} fields selected`}</div>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                {list.length === 1 && <span className="pill xs">{FIELD_TYPES[f.type].label}</span>}
                <select className="input sm" aria-label="Field signer" value={list.every((x) => x.signerId === f.signerId) ? f.signerId : ''} onChange={(e) => setFields(fields.map((x) => (sel.includes(x.id) ? { ...x, signerId: e.target.value } : x)))}>{!list.every((x) => x.signerId === f.signerId) && <option value="">Mixed signers</option>}{signers.map((x, i) => <option key={x.id} value={x.id}>{x.name || `Signer ${i + 1}`}</option>)}</select>
                {list.length === 1 && (f.type === 'text' || f.type === 'checkbox') && <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={f.required} onChange={(e) => setFields(fields.map((x) => (x.id === f.id ? { ...x, required: e.target.checked } : x)))} />Required</label>}
              </div>
              <div className="row ep-sel-acts">
                <button className="btn sm" id="ep-copy" onClick={copySel}><Icon name="copy" size={13} />Copy</button>
                <button className="btn sm" id="ep-dup" onClick={duplicate}><Icon name="plus" size={13} />Duplicate</button>
                {pages?.length > 1 && <button className="btn sm" id="ep-every" onClick={toEveryPage} title="Put the same field in the same spot on every page — handy for initials"><Icon name="list" size={13} />Every page</button>}
                <button className="btn sm ghost" onClick={removeSel}><Icon name="trash" size={13} />Remove</button>
              </div>
            </div>); })()}
          <div className="ep-sec">
            <div className="ep-h">Email</div>
            <input className="input sm" aria-label="Request name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Document name" />
            <textarea className="input sm" aria-label="Message to signers" style={{ marginTop: 6, minHeight: 64 }} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message to signers (optional)" />
          </div>
          {problems.length > 0 && fields.length > 0 && <div className="ep-sec ep-problems">{problems.slice(0, 3).map((p) => <div key={p}>• {p}</div>)}</div>}
        </aside>
        {ghost && <div className="ep-ghost" style={{ left: ghost.x - ghost.w / 2, top: ghost.y - ghost.h / 2, width: ghost.w, height: ghost.h, '--c': color(active) }}><span className="ep-flabel">{ghost.type === 'checkbox' ? '' : FIELD_TYPES[ghost.type].label}</span></div>}
        <div className={'ep-viewer' + (placing ? ' placing' : '') + (ghost ? ' dropping' : '')} ref={viewer}>
          {error ? <div className="banner">{error}</div> : !pages ? <div className="empty big">Loading document…</div> : pages.map((pg, i) => (
            <div key={i} className="ep-pagewrap">
              <div className="ep-page" data-page={i} style={{ aspectRatio: `${pg.w} / ${pg.h}` }} onClick={(e) => place(i, e)} onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); lastPt.current = { page: i, fx: (e.clientX - b.left) / b.width, fy: (e.clientY - b.top) / b.height }; }} onPointerLeave={() => { lastPt.current = null; }}>
                <PageCanvas pg={pg.pg} />
                {fields.filter((f) => f.page === i).map((f) => {
                  const sg = signers.find((x) => x.id === f.signerId);
                  return (
                    <div key={f.id} className={'ep-field' + (sel.includes(f.id) ? ' sel' : '')} data-type={f.type} style={{ left: f.x * 100 + '%', top: f.y * 100 + '%', width: f.w * 100 + '%', height: f.h * 100 + '%', '--c': color(f.signerId) }} onPointerDown={(e) => drag(f, e, 'move')} onClick={(e) => e.stopPropagation()} title={`${FIELD_TYPES[f.type].label} · ${sg?.name || ''}`}>
                      <span className="ep-flabel">{f.type === 'checkbox' ? '' : FIELD_TYPES[f.type].label}</span>
                      <span className="ep-resize" onPointerDown={(e) => drag(f, e, 'resize')} />
                    </div>
                  );
                })}
              </div>
              <div className="dim ep-pnum">Page {i + 1} of {pages.length}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PageCanvas({ pg }) {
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
              <button className="btn xs" disabled={busy === x.id} onClick={() => act(x.id, 'link', { envId: e.id, signerId: x.id }, 'Signing link copied')}><Icon name="copy" size={12} />Link</button>
              {e.emailed && <button className="btn xs" disabled={busy === x.id + 'm'} onClick={() => act(x.id + 'm', 'remind', { envId: e.id, signerId: x.id }, 'Reminder sent')}><Icon name="mail" size={12} />Remind</button>}
            </span>
          )}
        </div>
      ))}</div>
      {e.status === 'declined' && <div className="review-note rejected">{e.signers.find((x) => x.status === 'declined')?.name} declined: {e.signers.find((x) => x.status === 'declined')?.declineReason}</div>}
      {e.status === 'voided' && <div className="review-note voided">Voided: {e.voidReason}</div>}
      {e.status === 'sent' && target && <div className="dim env-note"><Icon name="folder" size={12} /> Will be filed in {target.name} when everyone signs</div>}
      <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
        {e.status === 'completed' && <a className="btn sm" href={`/api/esign/file?envId=${e.id}`} target="_blank" rel="noopener"><Icon name="eye" size={13} />Signed copy</a>}
        {e.status === 'completed' && !e.docId && !filing && <button className="btn sm primary" onClick={() => setFiling(true)}><Icon name="folder" size={13} />File in a transaction</button>}
        {e.status === 'completed' && e.docId && tx && context && <a className="btn sm ghost" href={'#tx-' + tx.id}><Icon name="folder" size={13} />Filed in {tx.name}</a>}
        {e.status === 'sent' && allSigned && <button className="btn sm primary" disabled={busy === e.id} onClick={() => act(e.id, 'finalize', { envId: e.id }, 'Signed copy ready')}>Finish signed copy</button>}
        {e.status === 'sent' && canVoid && !voiding && <button className="btn sm" onClick={() => open({ kind: 'esign', txId: e.txId, docId: e.docId, envId: e.id })} title="Fix the document, signers or fields and send a new request (this one is voided)"><Icon name="edit" size={13} />Correct</button>}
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
      <div className="scard-h"><Icon name="edit" size={15} /><span className="grow">Signatures</span><button className="btn xs" id="tx-new-sign" onClick={() => open({ kind: 'esign-new', txId: tx.id })}><Icon name="plus" size={12} />Request signatures</button></div>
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
