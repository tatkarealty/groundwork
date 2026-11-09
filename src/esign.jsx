// Groundwork e-sign, sender side: place fields on a PDF, send it, and track signatures.
import { useApp, relInfo } from './ctx.js';
import { Icon } from './ui.jsx';
import { fullName, stamp } from './lib.js';
import { FIELD_TYPES, SIGNER_COLORS, ENV_STATUS, SIGNER_STATUS, MAX_SIGNERS } from './esigndata.js';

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
export function SendForSignature({ tx, doc, onClose }) {
  const { s, dispatch, toast, account } = useApp();
  const vIndex = doc.versions.length - 1;
  const contact = s.contacts.find((c) => c.id === tx.contactId);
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
  const [signers, setSigners] = useState(() => {
    const first = contact ? [suggestions[0], ...suggestions.filter((g) => coSigners.some((x) => x.email === g.email))] : [];
    return first.length ? first.map((g) => ({ id: cid('r'), ...g })) : [{ id: cid('r'), name: '', email: '', role: ROLE_FOR[tx.type] || '' }];
  });
  const [active, setActive] = useState(() => signers[0].id);
  const [fields, setFields] = useState([]);
  const [placing, setPlacing] = useState(null);
  const [ghost, setGhost] = useState(null);
  const [selected, setSelected] = useState(null);
  const [pages, setPages] = useState(null);
  const [error, setError] = useState('');
  const [name, setName] = useState(doc.name);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const viewer = useRef(null);

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const lib = await loadPdfJs();
        const r = await fetch(`/api/docs/file?docId=${doc.id}&v=${vIndex}`, { credentials: 'same-origin' });
        if (!r.ok) throw new Error('The document didn’t load.');
        const pdf = await lib.getDocument({ data: await r.arrayBuffer(), isEvalSupported: false }).promise;
        const out = [];
        for (let i = 1; i <= pdf.numPages; i++) { const pg = await pdf.getPage(i); const v = pg.getViewport({ scale: 1 }); out.push({ pg, w: v.width, h: v.height }); }
        if (!dead) setPages(out);
      } catch (e) { if (!dead) setError(e.message || 'The document didn’t load.'); }
    })();
    return () => { dead = true; };
  }, []);

  useEffect(() => {
    const k = (e) => {
      if (e.key === 'Escape') { if (placing) setPlacing(null); else if (selected) setSelected(null); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { setFields((fs) => fs.filter((f) => f.id !== selected)); setSelected(null); }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [placing, selected]);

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
    setSelected(f.id);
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
      const d = await esignApi('create', { txId: tx.id, docId: doc.id, v: vIndex, name: name.trim(), message: message.trim(), signers: signers.map((x) => ({ ...x, name: x.name.trim(), email: x.email.trim() })), fields: fields.map(({ id, ...f }) => f) });
      dispatch({ type: 'env/merge', envelope: d.envelope });
      if (d.doc) dispatch({ type: 'doc/merge', doc: d.doc });
      setResult(d);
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
        <b>Send for signature</b>
        <span className="dim ellipsis grow">{doc.name} · {doc.versions[vIndex].fileName}</span>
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
            <div className="dim ep-tip">{placing ? 'Click on the page to place it. Hold Shift to place several. Esc to stop.' : 'Drag a field onto the document. Drag placed fields to move them, drag the corner to resize, Delete to remove.'}</div>
          </div>
          {selected && (() => { const f = fields.find((x) => x.id === selected); if (!f) return null; return (
            <div className="ep-sec">
              <div className="ep-h">Selected field</div>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <span className="pill xs">{FIELD_TYPES[f.type].label}</span>
                <select className="input sm" aria-label="Field signer" value={f.signerId} onChange={(e) => setFields(fields.map((x) => (x.id === f.id ? { ...x, signerId: e.target.value } : x)))}>{signers.map((x, i) => <option key={x.id} value={x.id}>{x.name || `Signer ${i + 1}`}</option>)}</select>
                {(f.type === 'text' || f.type === 'checkbox') && <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={f.required} onChange={(e) => setFields(fields.map((x) => (x.id === f.id ? { ...x, required: e.target.checked } : x)))} />Required</label>}
                <button className="btn sm ghost" onClick={() => { setFields(fields.filter((x) => x.id !== f.id)); setSelected(null); }}><Icon name="trash" size={13} />Remove</button>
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
              <div className="ep-page" data-page={i} style={{ aspectRatio: `${pg.w} / ${pg.h}` }} onClick={(e) => place(i, e)}>
                <PageCanvas pg={pg.pg} />
                {fields.filter((f) => f.page === i).map((f) => {
                  const sg = signers.find((x) => x.id === f.signerId);
                  return (
                    <div key={f.id} className={'ep-field' + (selected === f.id ? ' sel' : '')} data-type={f.type} style={{ left: f.x * 100 + '%', top: f.y * 100 + '%', width: f.w * 100 + '%', height: f.h * 100 + '%', '--c': color(f.signerId) }} onPointerDown={(e) => drag(f, e, 'move')} onClick={(e) => e.stopPropagation()} title={`${FIELD_TYPES[f.type].label} · ${sg?.name || ''}`}>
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
export function Signatures({ tx }) {
  const { s, dispatch, toast, account } = useApp();
  const envs = (s.envelopes || []).filter((e) => e.txId === tx.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [voiding, setVoiding] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(null);
  if (!envs.length) return null;
  const act = async (key, path, body, msg) => {
    setBusy(key);
    try {
      const d = await esignApi(path, body);
      if (d.envelope) dispatch({ type: 'env/merge', envelope: d.envelope });
      if (d.doc) dispatch({ type: 'doc/merge', doc: d.doc });
      if (d.url) toast((await copy(d.url)) ? msg : 'Link: ' + d.url); else toast(msg);
    } catch (e) { toast(e.message); }
    setBusy(null);
  };
  const canVoid = (e) => account && (account.role === 'owner' || e.createdBy?.email === account.email);
  return (
    <div className="panel">
      <div className="scard-h"><Icon name="edit" size={15} /><span className="grow">Signatures</span></div>
      <div className="list">
        {envs.map((e) => {
          const st = ENV_STATUS[e.status] || ENV_STATUS.sent;
          const allSigned = e.signers.every((x) => x.status === 'signed');
          return (
            <div key={e.id} className="env-row">
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <b className="grow ellipsis" style={{ minWidth: 0 }}>{e.name}</b>
                <span className={'pill xs ' + st.tone}>{st.label}</span>
              </div>
              <div className="sub-line">Sent by {e.createdBy?.name} · {stamp(e.createdAt)}{e.completedAt ? ' · completed ' + stamp(e.completedAt) : ''}</div>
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
              {e.status === 'voided' && <div className="review-note">Voided: {e.voidReason}</div>}
              <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                {e.status === 'completed' && <a className="btn sm" href={`/api/esign/file?envId=${e.id}`} target="_blank" rel="noopener"><Icon name="eye" size={13} />Signed copy</a>}
                {e.status === 'sent' && allSigned && <button className="btn sm primary" disabled={busy === e.id} onClick={() => act(e.id, 'finalize', { envId: e.id }, 'Signed copy added')}>Finish signed copy</button>}
                {e.status === 'sent' && canVoid(e) && voiding !== e.id && <button className="btn sm ghost" onClick={() => { setVoiding(e.id); setReason(''); }}>Void</button>}
              </div>
              {voiding === e.id && (
                <div className="row" style={{ gap: 6, marginTop: 6 }}>
                  <input className="input sm grow" aria-label="Reason for voiding" placeholder="Reason (signers will see it)" value={reason} onChange={(ev) => setReason(ev.target.value)} autoFocus />
                  <button className="btn sm danger" disabled={!reason.trim() || busy === e.id} onClick={async () => { await act(e.id, 'void', { envId: e.id, reason: reason.trim() }, 'Voided — the links no longer work'); setVoiding(null); }}>Void</button>
                  <button className="btn sm ghost" onClick={() => setVoiding(null)}>Cancel</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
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
