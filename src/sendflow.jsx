// Sending a document for signature, step by step (like DocuSign):
//   1. Documents  2. Recipients  3. Fields  4. Review & send
import { useApp, relInfo } from './ctx.js';
import { Icon, Menu } from './ui.jsx';
import { fullName } from './lib.js';
import { FIELD_TYPES, SIGNER_COLORS, MAX_SIGNERS } from './esigndata.js';
import { loadPdfJs, isPdf, esignApi, uploadDraft, PageCanvas, FileToPicker } from './esign.jsx';

const { useState, useEffect, useRef } = React;
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
let seq = 0; const cid = (p) => p + (++seq) + Math.random().toString(36).slice(2, 6);
const TOOL_ICON = { signature: 'edit', initials: 'text', date: 'cal', name: 'user', text: 'note', checkbox: 'check' };
const TOOL_HINT = { signature: 'Where they sign', initials: 'Where they initial', date: 'Filled in when they sign', name: 'Their full name, filled in', text: 'Something they type', checkbox: 'A box they check' };
const CO_ROLE = { buyer: 'Co-buyer', listing: 'Co-seller', lease: 'Co-tenant', comsale: 'Co-buyer', comlease: 'Co-tenant' };
const ROLE_FOR = { buyer: 'Buyer', listing: 'Seller', lease: 'Tenant', comsale: 'Buyer', comlease: 'Tenant' };
const TAG = { signature: 'Sign', initials: 'Initial', date: 'Date', name: 'Name', text: 'Text', checkbox: 'Check' };
const initialsOf = (n) => String(n || '').trim().split(/\s+/).map((p) => p[0] || '').join('').toUpperCase().slice(0, 3);
// What will show up in the box once they sign, so it's easy to line up with the document.
function FieldPreview({ type, name }) {
  if (type === 'signature') return <span className="fp fp-script">{name?.trim() || 'Signature'}</span>;
  if (type === 'initials') return <span className="fp fp-script">{initialsOf(name) || 'Init'}</span>;
  if (type === 'date') return <span className="fp fp-text">{new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })}</span>;
  if (type === 'name') return <span className="fp fp-text">{name?.trim() || 'Full name'}</span>;
  if (type === 'text') return <span className="fp fp-text fp-hint">Text</span>;
  return <span className="fp fp-check">✓</span>;
}
const STEPS = [['docs', 'Documents'], ['recipients', 'Recipients'], ['fields', 'Fields'], ['review', 'Review & send']];
const fmtSize = (n) => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
async function copy(text) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }

let clip = null; // copied fields, kept while the app is open so they can be pasted into another request

// Opened with: a transaction document (txId + docId), a PDF from the computer (draft),
// an earlier request to correct (from), or nothing (pick the document in step 1).
export function SendForSignature({ txId: txId0, docId: docId0, from, draft, contactId, fileTo: fileTo0, onClose }) {
  const { s, dispatch, toast, account } = useApp();
  const [step, setStep] = useState(from ? 'recipients' : 'docs');
  // The documents in this request, in order. Each is a transaction document, an uploaded PDF, or an earlier request's original.
  const [srcs, setSrcs] = useState(() => {
    const it = from ? (from.docId && from.txId && !from.parts ? { kind: 'doc', txId: from.txId, docId: from.docId, v: Number.isInteger(from.version) ? from.version : null } : { kind: 'env', envId: from.id, fileName: from.fileName })
      : docId0 ? { kind: 'doc', txId: txId0, docId: docId0, v: null } : draft ? { kind: 'draft', file: draft, path: null } : null;
    return it ? [{ ...it, key: cid('d'), rev: 0 }] : [];
  });
  const info = (it) => {
    if (!it) return {};
    const d = it.kind === 'doc' ? (s.docs || []).find((x) => x.id === it.docId) : null;
    const v = d ? (it.v ?? d.versions.length - 1) : 0;
    const fileName = it.kind === 'doc' ? d?.versions[v]?.fileName : it.kind === 'draft' ? it.file.name : it.fileName;
    return { doc: d, vIndex: v, docTx: d ? (s.transactions || []).find((t) => t.id === d.txId) : null, fileName, label: d?.name || String(fileName || '').replace(/\.pdf$/i, '') };
  };
  const src = srcs[0] || null;
  const { doc, vIndex, docTx } = info(src);
  const multi = srcs.length > 1;
  const [client, setClient] = useState(contactId || from?.contactId || docTx?.contactId || (txId0 && (s.transactions || []).find((t) => t.id === txId0)?.contactId) || '');
  const [fileTo, setFileTo] = useState(() => fileTo0 || from?.fileTo || (txId0 && !docId0 ? { txId: txId0, item: 'other' } : null));
  const tx = docTx || (s.transactions || []).find((t) => t.id === (fileTo?.txId || from?.txId || txId0)) || null;
  const txType = tx?.type || 'buyer';
  const srcName = multi ? `${srcs.length} documents` : info(src).fileName;
  const contact = s.contacts.find((c) => c.id === client);
  const uploads = useRef(new Map()); // document key -> upload promise

  // Who might sign: the client, their spouse/partner, other relationships, transaction parties, and you.
  const coSigners = (contact?.relationships || []).filter((r) => ['Spouse', 'Partner'].includes(r.type)).map((r) => relInfo(s, r)).filter((r) => r.email).map((r) => ({ name: r.name, email: r.email, role: CO_ROLE[txType] || 'Co-signer' }));
  const seen = new Set();
  const suggestions = [
    contact && { name: fullName(contact), email: contact.emails?.[0]?.v || '', role: ROLE_FOR[txType] || 'Client' },
    ...coSigners,
    ...(contact?.relationships || []).filter((r) => !['Spouse', 'Partner'].includes(r.type)).map((r) => ({ ...relInfo(s, r), role: r.type })).filter((r) => r.email),
    ...(tx?.parties || []).filter((p) => p.email).map((p) => ({ name: p.name, email: p.email, role: p.role })),
    account && { name: account.name, email: account.email, role: 'Agent', me: true },
  ].filter(Boolean).filter((g) => { const k = (g.email || g.name).toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true; });

  // Recipients: people who sign, and people who only get a copy.
  const fromMap = useRef(null);
  if (from && !fromMap.current) fromMap.current = Object.fromEntries(from.signers.map((x) => [x.id, cid('r')]));
  const [recips, setRecips] = useState(() => {
    if (from) return [...from.signers.map((x) => ({ id: fromMap.current[x.id], name: x.name, email: x.email, role: x.role || '', order: x.order || 1, action: 'sign' })), ...(from.ccs || []).map((c) => ({ id: cid('r'), name: c.name, email: c.email, role: '', order: 1, action: 'cc' }))];
    return [];
  });
  const [ordered, setOrdered] = useState(!!from?.ordered);
  const seeded = useRef(!!from);
  const signers = recips.filter((r) => r.action === 'sign');
  const [active, setActive] = useState(null);
  const activeId = signers.some((x) => x.id === active) ? active : signers[0]?.id;
  const [fields, setFields] = useState(() => (from ? from.fields.map((f) => ({ id: cid('f'), signerId: fromMap.current[f.signerId], type: f.type, page: f.page, x: f.x, y: f.y, w: f.w, h: f.h, required: f.required })) : []));

  const [placing, setPlacing] = useState(null);
  const [ghost, setGhost] = useState(null);
  const [sel, setSel] = useState([]);
  const setSelected = (id) => setSel(id ? [id] : []);
  const lastPt = useRef(null);
  const fileRef = useRef(null);
  const [replacing, setReplacing] = useState(false);
  const [pages, setPages] = useState(null);
  const [error, setError] = useState('');
  const [name, setName] = useState(from?.name || doc?.name || String(srcName || '').replace(/\.pdf$/i, ''));
  const [subject, setSubject] = useState(from?.subject || '');
  const [message, setMessage] = useState(from?.message || '');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const viewer = useRef(null);

  // Fill in the client and their spouse the first time you reach Recipients.
  useEffect(() => {
    if (step !== 'recipients' || seeded.current) return;
    seeded.current = true;
    const first = contact ? [suggestions[0], ...suggestions.filter((g) => coSigners.some((x) => x.email === g.email))] : [];
    setRecips(first.length ? first.map((g, i) => ({ id: cid('r'), name: g.name, email: g.email, role: g.role, order: i + 1, action: 'sign' })) : [{ id: cid('r'), name: '', email: '', role: ROLE_FOR[txType] || '', order: 1, action: 'sign' }]);
  }, [step]);

  // Picked PDFs start uploading right away.
  useEffect(() => {
    for (const it of srcs) {
      if (it.kind !== 'draft' || it.path || uploads.current.has(it.key + ':' + it.rev)) continue;
      const k = it.key, rev = it.rev;
      const pr = uploadDraft(it.file).then((path) => { setSrcs((xs) => xs.map((x) => (x.key === k && x.rev === rev ? { ...x, path } : x))); return path; });
      pr.catch((e) => toast(e.message));
      uploads.current.set(k + ':' + rev, pr);
    }
  }, [srcs]);
  const pathOf = async (it) => it.path || (await uploads.current.get(it.key + ':' + it.rev));

  // Load every document's pages, in order. Fields keep their place in their own document when
  // documents are added, removed, moved or replaced.
  const loaded = useRef(new Map()); // sig -> pages
  const layout = useRef([]); // [{ key, start, count }]
  const sigOf = (it) => `${it.key}:${it.rev}:${it.kind === 'doc' ? info(it).vIndex : ''}`;
  const srcKey = srcs.map(sigOf).join('|');
  useEffect(() => {
    if (!srcs.length) { setPages(null); layout.current = []; return; }
    let dead = false;
    setError('');
    (async () => {
      try {
        const lib = await loadPdfJs();
        const out = [], next = [];
        for (const it of srcs) {
          const sig = sigOf(it);
          let list = loaded.current.get(sig);
          if (!list) {
            let bytes;
            if (it.kind === 'draft') bytes = await it.file.arrayBuffer();
            else {
              const r = await fetch(it.kind === 'doc' ? `/api/docs/file?docId=${it.docId}&v=${info(it).vIndex}` : `/api/esign/file?envId=${it.envId}&which=original`, { credentials: 'same-origin' });
              if (!r.ok) throw new Error(`${info(it).label || 'A document'} didn’t load.`);
              bytes = await r.arrayBuffer();
            }
            const pdf = await lib.getDocument({ data: bytes, isEvalSupported: false }).promise;
            list = [];
            for (let i = 1; i <= pdf.numPages; i++) { const pg = await pdf.getPage(i); const v = pg.getViewport({ scale: 1 }); list.push({ pg, w: v.width, h: v.height }); }
            loaded.current.set(sig, list);
          }
          next.push({ key: it.key, start: out.length, count: list.length });
          list.forEach((p, i) => out.push({ ...p, key: it.key, local: i, label: info(it).label }));
        }
        if (dead) return;
        const prev = layout.current;
        layout.current = next;
        setPages(out);
        if (prev.length) {
          setFields((fs) => {
            let lost = 0;
            const kept = fs.map((f) => {
              const from0 = prev.find((l) => f.page >= l.start && f.page < l.start + l.count);
              const to = from0 && next.find((l) => l.key === from0.key);
              const local = from0 ? f.page - from0.start : -1;
              if (!to || local >= to.count) { lost++; return null; }
              return { ...f, page: to.start + local };
            }).filter(Boolean);
            if (lost) toast(`${lost} field${lost === 1 ? ' was' : 's were'} on pages that are gone and ${lost === 1 ? 'was' : 'were'} removed`);
            return kept;
          });
        }
      } catch (e) { if (!dead) setError(e.message || 'The document didn’t load.'); }
    })();
    return () => { dead = true; };
  }, [srcKey]);

  const addFiles = (list) => {
    const ok = [];
    for (const f of list) {
      if (!f) continue;
      if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { toast(`${f.name} isn’t a PDF`); continue; }
      if (f.size > 50 * 1024 * 1024) { toast(`${f.name} is over 50 MB`); continue; }
      ok.push({ kind: 'draft', file: f, path: null, key: cid('d'), rev: 0 });
    }
    if (!ok.length) return;
    if (!srcs.length && !name) setName(ok.length === 1 ? ok[0].file.name.replace(/\.pdf$/i, '') : '');
    setSrcs((xs) => [...xs, ...ok]);
  };
  const pickFile = (f) => addFiles(Array.isArray(f) ? f : [f]);
  const pickDoc = (d) => {
    if (srcs.some((x) => x.kind === 'doc' && x.docId === d.id)) { toast('That document is already added'); return; }
    if (!srcs.length) setName(d.name);
    setSrcs((xs) => [...xs, { kind: 'doc', txId: d.txId, docId: d.id, v: null, key: cid('d'), rev: 0 }]);
    const t = (s.transactions || []).find((x) => x.id === d.txId); if (t?.contactId && !client) setClient(t.contactId);
  };
  const removeSrc = (key) => setSrcs((xs) => xs.filter((x) => x.key !== key));
  const moveSrc = (key, d) => setSrcs((xs) => { const i = xs.findIndex((x) => x.key === key), j = i + d; if (j < 0 || j >= xs.length) return xs; const n = xs.slice(); [n[i], n[j]] = [n[j], n[i]]; return n; });
  const [dragKey, setDragKey] = useState(null);
  const [overKey, setOverKey] = useState(null);
  const [overPos, setOverPos] = useState('before');
  const dropDoc = (from0, to, pos) => setSrcs((xs) => {
    if (from0 === to) return xs;
    const moving = xs.find((x) => x.key === from0);
    const rest = xs.filter((x) => x.key !== from0);
    const j = rest.findIndex((x) => x.key === to) + (pos === 'after' ? 1 : 0);
    return [...rest.slice(0, j), moving, ...rest.slice(j)];
  });
  const setSrcFileTo = (key, ft) => setSrcs((xs) => xs.map((x) => (x.key === key ? { ...x, fileTo: ft } : x)));

  // Swap in a new PDF for one document and keep its fields. A transaction document gets it as a new version.
  const [replaceKey, setReplaceKey] = useState(null);
  const replaceDoc = async (file, key = replaceKey || src?.key) => {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') { toast('Pick a PDF'); return; }
    const it = srcs.find((x) => x.key === key);
    if (!it) return;
    if (it.kind !== 'doc') { setSrcs((xs) => xs.map((x) => (x.key === key ? { ...x, kind: 'draft', file, path: null, rev: x.rev + 1 } : x))); toast('Document replaced — its fields stayed in place'); return; }
    const d = info(it).doc;
    setReplacing(true);
    try {
      const post = async (path, body) => { const r = await fetch('/api/docs/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const dd = await r.json().catch(() => ({})); if (!r.ok) throw new Error(dd.error || 'Upload failed. Try again.'); return dd; };
      const u = await post('upload', { txId: d.txId, item: d.item, docId: d.id, fileName: file.name, size: file.size, type: 'application/pdf' });
      const form = new FormData(); form.append('cacheControl', '3600'); form.append('', file);
      const put = await fetch(u.uploadUrl, { method: 'PUT', body: form, headers: { 'x-upsert': 'false' } });
      if (!put.ok) throw new Error('The file couldn’t be uploaded. Check your connection and try again.');
      const { doc: nd } = await post('commit', { txId: d.txId, docId: d.id, path: u.path, item: d.item, fileName: file.name, size: file.size, type: 'application/pdf', name: d.name });
      dispatch({ type: 'doc/merge', doc: nd });
      setSrcs((xs) => xs.map((x) => (x.key === key ? { ...x, v: nd.versions.length - 1, rev: x.rev + 1 } : x)));
      toast('Document replaced — its fields stayed in place');
    } catch (e) { toast(e.message); }
    setReplacing(false);
  };

  /* ---- recipients ---- */
  const color = (sid) => SIGNER_COLORS[Math.max(0, signers.findIndex((x) => x.id === sid)) % SIGNER_COLORS.length];
  const addRecip = (sug, action = 'sign') => {
    if (recips.length >= MAX_SIGNERS * 2 || (action === 'sign' && signers.length >= MAX_SIGNERS)) return;
    const order = Math.max(0, ...signers.map((x) => x.order)) + 1;
    setRecips([...recips, { id: cid('r'), name: sug?.name || '', email: sug?.email || '', role: sug?.role || '', order, action }]);
  };
  const setRecip = (id, k, v) => {
    if (k === 'action' && v === 'cc') {
      const n = fields.filter((f) => f.signerId === id).length;
      if (n) { setFields((fs) => fs.filter((f) => f.signerId !== id)); toast(`${n} field${n === 1 ? '' : 's'} removed — people who get a copy don’t sign`); }
    }
    setRecips((rs) => rs.map((x) => (x.id === id ? { ...x, [k]: v } : x)));
  };
  const fillRecip = (id, g) => setRecips((rs) => rs.map((x) => (x.id === id ? { ...x, name: g.name, email: g.email, role: g.role || x.role } : x)));
  // Everyone in your CRM you could send to: people, their spouses and other relationships, transaction parties, your team.
  const directory = React.useMemo(() => {
    const out = [], seen = new Set();
    const add = (g) => { const k = (g.email || '').toLowerCase(); if (!g.name || !k || seen.has(k)) return; seen.add(k); out.push(g); };
    const typeOf = (cid) => (s.transactions || []).find((t) => t.contactId === cid && t.status !== 'Cancelled')?.type;
    for (const p of s.contacts) {
      if (p.stage === 'Trash') continue;
      const tt = typeOf(p.id);
      for (const e of p.emails || []) add({ name: fullName(p), email: e.v, role: ROLE_FOR[tt] || (p.id === client ? ROLE_FOR[txType] || 'Client' : ''), sub: p.stage });
      for (const r of p.relationships || []) { const ri = relInfo(s, r); add({ name: ri.name, email: ri.email, role: ['Spouse', 'Partner'].includes(r.type) ? CO_ROLE[tt || txType] || 'Co-signer' : r.type, sub: `${r.type} of ${fullName(p)}` }); }
    }
    for (const t of s.transactions || []) for (const pa of t.parties || []) add({ name: pa.name, email: pa.email, role: pa.role, sub: `${pa.role || 'Party'} · ${t.name}` });
    for (const u of s.users) add({ name: u.name, email: u.email, role: 'Agent', sub: 'Your team' });
    return out;
  }, [s.contacts, s.transactions, s.users, client, txType]);
  const removeRecip = (id) => { setRecips(recips.filter((x) => x.id !== id)); setFields(fields.filter((f) => f.signerId !== id)); };
  const moveRecip = (id, d) => {
    const i = recips.findIndex((x) => x.id === id), j = i + d;
    if (j < 0 || j >= recips.length) return;
    const next = recips.slice(); [next[i], next[j]] = [next[j], next[i]];
    let o = 0; setRecips(next.map((x) => (x.action === 'sign' ? { ...x, order: ++o } : x)));
  };

  /* ---- fields: copy, paste, duplicate ---- */
  const clamp = (v, size) => Math.min(Math.max(v, 0), 1 - size);
  const copySel = () => { const list = fields.filter((f) => sel.includes(f.id)); if (!list.length) return false; clip = list.map(({ id, ...f }) => f); toast(list.length === 1 ? 'Field copied' : `${list.length} fields copied`); return true; };
  const pasteClip = (at) => {
    if (!clip?.length || !pages) return;
    const minX = Math.min(...clip.map((f) => f.x)), minY = Math.min(...clip.map((f) => f.y));
    const pt = at === undefined ? lastPt.current : at;
    const made = clip.map((f) => {
      const page = Math.min(pt ? pt.page : f.page, pages.length - 1);
      const x = pt ? pt.fx + (f.x - minX) : f.x + 0.02, y = pt ? pt.fy + (f.y - minY) : f.y + 0.015;
      return { ...f, id: cid('f'), page, x: clamp(x, f.w), y: clamp(y, f.h), signerId: signers.some((g) => g.id === f.signerId) ? f.signerId : activeId };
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
    if (step !== 'fields') return undefined;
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

  const dropAt = (pi, el, clientX, clientY, type) => {
    const box = el.getBoundingClientRect();
    const pg = pages[pi], t = FIELD_TYPES[type];
    const w = t.w / pg.w, h = t.h / pg.h;
    const fx = (clientX - box.left) / box.width, fy = (clientY - box.top) / box.height;
    const f = { id: cid('f'), signerId: activeId, type, page: pi, w, h, x: Math.min(Math.max(fx - w / 2, 0), 1 - w), y: Math.min(Math.max(fy - h / 2, 0), 1 - h), required: type !== 'checkbox' };
    setFields((fs) => [...fs, f]); setSelected(f.id);
  };
  const place = (pi, e) => {
    if (!placing) { setSelected(null); return; }
    dropAt(pi, e.currentTarget, e.clientX, e.clientY, placing);
    if (!e.shiftKey) setPlacing(null);
  };
  // Drag a field from the palette onto a page. A plain click switches to click-to-place.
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
  const jumpTo = (i) => viewer.current?.querySelectorAll('.ep-pagewrap')[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  /* ---- what's missing at each step ---- */
  const docProblems = !srcs.length ? ['Add a document'] : error ? [error] : srcs.some((x) => x.kind === 'draft' && !x.path && !uploads.current.has(x.key + ':' + x.rev)) ? ['Still uploading…'] : [];
  const recipProblems = [];
  if (!signers.length) recipProblems.push('Add at least one person who needs to sign');
  recips.forEach((x, i) => {
    const label = x.name.trim() || `Recipient ${i + 1}`;
    if (!x.name.trim()) recipProblems.push(`Recipient ${i + 1} needs a name`);
    if (!EMAIL.test(x.email.trim())) recipProblems.push(`${label} needs a valid email`);
  });
  if (new Set(signers.map((x) => x.email.trim().toLowerCase())).size !== signers.length) recipProblems.push('Each signer needs their own email');
  const fieldProblems = signers.filter((x) => !fields.some((f) => f.signerId === x.id && !FIELD_TYPES[f.type].auto)).map((x, i) => `Add a signature or field for ${x.name.trim() || 'signer ' + (i + 1)}`);
  const stepProblems = { docs: docProblems, recipients: recipProblems, fields: fieldProblems, review: [...docProblems, ...recipProblems, ...fieldProblems] };
  const idx = STEPS.findIndex((x) => x[0] === step);
  const canReach = (k) => { const j = STEPS.findIndex((x) => x[0] === k); return STEPS.slice(0, j).every(([key]) => !stepProblems[key].length); };
  const next = () => { if (stepProblems[step].length) { toast(stepProblems[step][0]); return; } setStep(STEPS[idx + 1][0]); setPlacing(null); setSel([]); };
  const back = () => { setStep(STEPS[idx - 1][0]); setPlacing(null); setSel([]); };
  const defaultSubject = `Please sign: ${name.trim() || 'document'}`;

  const send = async () => {
    if (stepProblems.review.length) { toast(stepProblems.review[0]); return; }
    setSending(true);
    try {
      let source;
      if (multi) {
        const parts = [];
        for (const it of srcs) parts.push(it.kind === 'doc' ? { docId: it.docId, v: info(it).vIndex } : { draftPath: await pathOf(it), fileName: it.file.name, fileTo: it.fileTo !== undefined ? it.fileTo || undefined : fileTo?.txId ? fileTo : undefined });
        if (srcs.some((x) => x.kind === 'env')) throw new Error('Remove the earlier document or send it on its own.');
        source = { parts, txId: fileTo?.txId || undefined, fileTo: fileTo?.txId ? fileTo : undefined };
      } else source = src.kind === 'doc' ? { txId: doc.txId, docId: doc.id, v: vIndex }
        : src.kind === 'draft' ? { draftPath: await pathOf(src), fileName: src.file.name, txId: fileTo?.txId || undefined, fileTo: fileTo?.txId ? fileTo : undefined }
        : { fromEnv: src.envId, fileName: src.fileName, txId: fileTo?.txId || from?.txId || undefined, fileTo: fileTo?.txId ? fileTo : undefined };
      const d = await esignApi('create', {
        ...source, contactId: client || undefined, replaces: from?.id, name: name.trim(), subject: subject.trim() || undefined, message: message.trim(), ordered,
        signers: signers.map((x) => ({ id: x.id, name: x.name.trim(), email: x.email.trim(), role: x.role.trim(), order: x.order })),
        ccs: recips.filter((x) => x.action === 'cc').map((x) => ({ name: x.name.trim(), email: x.email.trim() })),
        fields: fields.filter((f) => signers.some((x) => x.id === f.signerId)).map(({ id, ...f }) => f),
      });
      dispatch({ type: 'env/merge', envelope: d.envelope });
      if (d.doc) dispatch({ type: 'doc/merge', doc: d.doc });
      for (const x of d.docs || []) dispatch({ type: 'doc/merge', doc: x });
      if (d.replaced) dispatch({ type: 'env/merge', envelope: d.replaced });
      setResult(d);
      toast(d.emailed ? 'Sent' : 'Ready — copy each signing link');
    } catch (e) { toast(e.message); }
    setSending(false);
  };

  /* ---------------- sent ---------------- */
  if (result) {
    const e = result.envelope;
    return (
      <div className="ep-shell" role="dialog" aria-label="Sent">
        <div className="ep-top"><span className="ep-title"><Icon name="edit" size={16} /><b>Sent</b></span><span className="grow" /><a className="btn" href={'#signatures-' + e.id} onClick={onClose}>View details</a><button className="btn primary" onClick={onClose}>Done</button></div>
        <div className="ep-scroll">
          <div className="ep-done panel">
            <div className="ep-done-ic"><Icon name="check" size={26} stroke={2.6} /></div>
            <h2>{result.emailed ? 'Your document has been sent' : 'Send each signer their link'}</h2>
            {result.replaced && <p className="dim">The earlier request was voided, so its links no longer work.</p>}
            <p className="dim">{result.emailed ? (e.ordered ? 'The first signer was emailed. Each person after them gets an email when it’s their turn. Each one confirms it’s them with a code sent to their email before signing.' : 'Each signer got their own private link by email. Before signing, they confirm it’s them with a code sent to that email, so a forwarded link can’t be used by someone else.') : 'Email isn’t set up yet, so copy each link and send it by text or email. Each link only works for that person.'}</p>
            <div className="list">{e.signers.map((x) => { const l = result.links.find((k) => k.signerId === x.id); return (
              <div className="li" key={x.id}>{e.ordered && <span className="order-n">{x.order}</span>}<div className="grow" style={{ minWidth: 0 }}><b>{x.name}</b> <span className="dim">· {x.role || 'Signer'} · {x.email}{x.status === 'queued' ? ' · waits their turn' : ''}</span>{!result.emailed && <div className="ep-link dim ellipsis">{l.url}</div>}</div>
                {result.emailed ? <span className="pill xs good">{x.status === 'queued' ? 'Emails on their turn' : 'Emailed'}</span> : <button className="btn sm" onClick={async () => toast((await copy(l.url)) ? 'Link copied' : 'Copy failed — select the link and copy it')}><Icon name="copy" size={14} />Copy link</button>}</div>); })}</div>
            {(e.ccs || []).length > 0 && <p className="dim" style={{ fontSize: 12.5 }}>{e.ccs.map((c) => c.name || c.email).join(', ')} will get a copy when everyone signs.</p>}
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- the wizard ---------------- */
  const selList = fields.filter((x) => sel.includes(x.id));
  const activeSigner = signers.find((x) => x.id === activeId);
  return (
    <div className="ep-shell" role="dialog" aria-label={from ? 'Correct and resend' : 'Send for signature'}>
      <div className="ep-top">
        <button className="icon-btn" onClick={onClose} aria-label="Close" title="Close without sending"><Icon name="x" /></button>
        <span className="ep-title"><b>{from ? 'Correct and resend' : 'New signing request'}</b><span className="dim ellipsis">{srcName || ''}{srcs.some((x) => x.kind === 'draft' && !x.path) ? ' · uploading…' : ''}</span></span>
        <ol className="stepper" aria-label="Steps">
          {STEPS.map(([k, label], i) => {
            const done = i < idx && !stepProblems[k].length;
            const ok = canReach(k);
            return <li key={k} className={(k === step ? 'on' : '') + (done ? ' done' : '')}><button disabled={!ok} onClick={() => { setStep(k); setPlacing(null); setSel([]); }} id={'step-' + k}><span className="st-n">{done ? <Icon name="check" size={12} stroke={3} /> : i + 1}</span><span className="st-l">{label}</span></button></li>;
          })}
        </ol>
        <span className="grow" />
        {idx > 0 && <button className="btn ghost" onClick={back} id="ep-back">Back</button>}
        {step !== 'review'
          ? <button className="btn primary" id="ep-next" onClick={next} title={stepProblems[step][0] || ''}>Next</button>
          : <button className="btn primary" id="esign-send" disabled={!!stepProblems.review.length || sending || !pages} title={stepProblems.review[0] || ''} onClick={send}>{sending ? 'Sending…' : 'Send'}</button>}
      </div>

      {step === 'docs' && (
        <div className="ep-scroll"><div className="wz">
          <h2 className="wz-h">Add documents</h2>
          {srcs.length > 0 && (
            <div className="wz-docs-list">
              {srcs.map((it, i) => {
                const inf = info(it); const lay = layout.current.find((l) => l.key === it.key);
                const first = pages?.find((p) => p.key === it.key);
                const target = it.fileTo !== undefined ? it.fileTo : fileTo;
                return (
                  <div className={'wz-doc panel' + (multi ? ' movable' : '') + (dragKey === it.key ? ' dragging' : '') + (overKey === it.key && dragKey !== it.key ? ' drop-' + overPos : '')} key={it.key} data-src={i}
                    draggable={multi} onDragStart={(e) => { if (!multi) return; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-gw-doc', it.key); setDragKey(it.key); }}
                    onDragEnd={() => { setDragKey(null); setOverKey(null); }}
                    onDragOver={(e) => { if (!dragKey) return; e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); setOverKey(it.key); setOverPos(e.clientY < b.top + b.height / 2 ? 'before' : 'after'); }}
                    onDrop={(e) => { if (!dragKey) return; e.preventDefault(); dropDoc(dragKey, it.key, overPos); setDragKey(null); setOverKey(null); }}>
                    {multi && <span className="drag-h" title="Drag to reorder" aria-hidden="true"><Icon name="menu" size={14} /></span>}
                    {multi && <span className="order-n">{i + 1}</span>}
                    <div className="wz-thumb">{first ? <PageCanvas pg={first.pg} /> : <span className="dim">{error ? '!' : '…'}</span>}</div>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <b className="ellipsis" style={{ display: 'block' }}>{inf.doc ? inf.doc.name : inf.label}</b>
                      <div className="dim ellipsis">{inf.fileName}{lay ? ` · ${lay.count} page${lay.count === 1 ? '' : 's'}` : ''}{it.kind === 'draft' ? ' · ' + fmtSize(it.file.size) + (it.path ? '' : ' · uploading…') : ''}</div>
                      {multi && (inf.doc && inf.docTx
                        ? <div className="dim wz-dest">Signed copy goes back into this checklist item</div>
                        : it.kind === 'draft' && <div className="wz-dest">{it.editing
                          ? <FileToPicker inline contactId={client} txId={target?.txId} item={target?.item} onPick={(t, k) => setSrcs((xs) => xs.map((x) => (x.key === it.key ? { ...x, fileTo: t ? { txId: t, item: k } : null, editing: false } : x)))} />
                          : <span className="dim">Signed copy → {target?.txId ? `${(s.transactions || []).find((t) => t.id === target.txId)?.name || 'transaction'}` : 'Needs filing'} <button className="linkish" onClick={() => setSrcs((xs) => xs.map((x) => (x.key === it.key ? { ...x, editing: true } : x)))}>Change</button></span>}</div>)}
                    </div>
                    {multi && <span className="wz-doc-tools"><button className="icon-btn xs" aria-label="Move up" disabled={i === 0} onClick={() => moveSrc(it.key, -1)}><Icon name="up" size={13} /></button><button className="icon-btn xs" aria-label="Move down" disabled={i === srcs.length - 1} onClick={() => moveSrc(it.key, 1)}><Icon name="down" size={13} /></button></span>}
                    {!(from && it.kind === 'env') && <button className="btn sm ghost" onClick={() => removeSrc(it.key)} id={i === 0 ? 'wz-remove' : undefined} aria-label={'Remove ' + (inf.label || 'document')}><Icon name="trash" size={13} />Remove</button>}
                  </div>
                );
              })}
              {error && <div className="banner">{error}</div>}
            </div>
          )}
          {srcs.length > 0 && !(from && src?.kind === 'env') ? <DocPicker key="more" onFile={pickFile} onDoc={pickDoc} txId={txId0 || docTx?.id} compact /> : !srcs.length && <DocPicker key="first" onFile={pickFile} onDoc={pickDoc} txId={txId0} />}
          <div className="wz-grid">
            <label className="field"><span>Name of this request</span><input className="input" id="wz-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Purchase contract — 6110 N 19th Pl" /></label>
            <label className="field"><span>Client</span><select id="nsr-client" className="input" value={client} onChange={(e) => setClient(e.target.value)}><option value="">No client</option>{[...s.contacts].filter((c) => c.stage !== 'Trash').sort((a, b) => fullName(a).localeCompare(fullName(b))).map((c) => <option key={c.id} value={c.id}>{fullName(c)}</option>)}</select></label>
            {srcs.length && srcs.every((x) => x.kind === 'doc')
              ? <div className="field full"><span>When everyone signs</span><div className="dim">{multi ? 'Each signed document goes back into its own checklist item' : <>The signed copy goes back into <b>{doc?.name}</b> in {docTx?.name}</>} and into the review queue.</div></div>
              : <label className="field full"><span>{multi ? 'When everyone signs, file uploaded documents in' : 'When everyone signs, file it in'}</span><FileToPicker inline contactId={client} txId={fileTo?.txId} item={fileTo?.item} onPick={(t, i) => setFileTo(t ? { txId: t, item: i } : null)} /></label>}
          </div>
        </div></div>
      )}

      {step === 'recipients' && (
        <div className="ep-scroll"><div className="wz">
          <h2 className="wz-h">Add recipients</h2>
          <label className="wz-order"><input type="checkbox" id="wz-ordered" checked={ordered} onChange={(e) => setOrdered(e.target.checked)} /><span><b>Set signing order</b><span className="dim"> — each person signs only after the ones before them</span></span></label>
          <div className="rc-list">
            {recips.map((x, i) => {
              const si = signers.findIndex((g) => g.id === x.id);
              return (
                <div key={x.id} className={'rc panel' + (x.action === 'cc' ? ' cc' : '')} style={{ '--c': x.action === 'sign' ? SIGNER_COLORS[si % SIGNER_COLORS.length] : 'var(--line-2)' }}>
                  {ordered && (x.action === 'sign'
                    ? <input className="input rc-order" type="number" min="1" max={MAX_SIGNERS} aria-label={`Recipient ${i + 1} order`} value={x.order} onChange={(e) => setRecip(x.id, 'order', Math.max(1, Math.min(MAX_SIGNERS, parseInt(e.target.value, 10) || 1)))} />
                    : <span className="rc-order cc-o">—</span>)}
                  <div className="rc-f">
                    <label className="field"><span>Name</span><PeopleInput label={`Recipient ${i + 1} name`} placeholder="Start typing a name…" value={x.name} onChange={(v) => setRecip(x.id, 'name', v)} directory={directory} onPick={(g) => fillRecip(x.id, g)} /></label>
                    <label className="field"><span>Email</span><PeopleInput label={`Recipient ${i + 1} email`} placeholder="name@example.com" type="email" value={x.email} onChange={(v) => setRecip(x.id, 'email', v)} directory={directory} onPick={(g) => fillRecip(x.id, g)} /></label>
                    <label className="field rc-role"><span>Role</span><input className="input" aria-label={`Recipient ${i + 1} role`} placeholder="Buyer, Seller…" value={x.role} onChange={(e) => setRecip(x.id, 'role', e.target.value)} disabled={x.action === 'cc'} /></label>
                    <label className="field rc-act"><span>Action</span><select className="input" aria-label={`Recipient ${i + 1} action`} value={x.action} onChange={(e) => setRecip(x.id, 'action', e.target.value)}><option value="sign">Needs to sign</option><option value="cc">Receives a copy</option></select></label>
                  </div>
                  <div className="rc-tools">
                    <button className="icon-btn xs" aria-label="Move up" disabled={i === 0} onClick={() => moveRecip(x.id, -1)}><Icon name="up" size={13} /></button>
                    <button className="icon-btn xs" aria-label="Move down" disabled={i === recips.length - 1} onClick={() => moveRecip(x.id, 1)}><Icon name="down" size={13} /></button>
                    <button className="icon-btn xs" aria-label={'Remove ' + (x.name || 'recipient')} onClick={() => removeRecip(x.id)}><Icon name="trash" size={13} /></button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="rc-add">
            <button className="btn" id="rc-add" onClick={() => addRecip()}><Icon name="plus" size={14} />Add recipient</button>
            {suggestions.filter((g) => !recips.some((x) => x.email && x.email.toLowerCase() === g.email.toLowerCase())).slice(0, 5).map((g, i) => <button key={i} className="chip" onClick={() => addRecip(g)}><Icon name="plus" size={12} />{g.me ? 'Me' : g.name} <span className="dim">· {g.role}</span></button>)}
          </div>
          {recipProblems.length > 0 && recips.some((x) => x.name || x.email) && <div className="wz-problems">{recipProblems.slice(0, 3).map((p) => <div key={p}>{p}</div>)}</div>}
        </div></div>
      )}

      {step === 'fields' && (
        <div className="ep-body">
          <aside className="ep-side">
            <div className="ep-sec">
              <div className="ep-h">Fields for</div>
              <div className="rp-pick">
                {signers.map((x, i) => (
                  <button key={x.id} className={'rp' + (x.id === activeId ? ' on' : '')} style={{ '--c': SIGNER_COLORS[i % SIGNER_COLORS.length] }} onClick={() => setActive(x.id)}>
                    <span className="ep-dot" /><span className="grow ellipsis">{x.name || 'Signer ' + (i + 1)}</span><span className="rp-n">{fields.filter((f) => f.signerId === x.id).length}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="ep-sec">
              <div className="ep-h">Standard fields</div>
              <div className="ep-tools" style={{ '--c': color(activeId) }}>{Object.entries(FIELD_TYPES).map(([k, t]) => (
                <button key={k} className={'ep-tool' + (placing === k ? ' on' : '')} data-field={k} onPointerDown={(e) => startDrag(k, e)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPlacing(placing === k ? null : k); } }} title="Drag onto the document, or click then click the page">
                  <span className="ep-tool-ic"><Icon name={TOOL_ICON[k]} size={15} /></span><span className="grow"><b>{t.label}</b><span className="dim">{TOOL_HINT[k]}</span></span>
                </button>
              ))}</div>
              <div className="dim ep-tip">{placing ? 'Click on the page to place it. Hold Shift to place several. Esc to stop.' : 'Drag a field onto the page for ' + (activeSigner?.name?.split(' ')[0] || 'this signer') + '.'}</div>
              {clip?.length > 0 && !sel.length && <button className="btn sm" style={{ marginTop: 8 }} onClick={() => pasteClip(null)}><Icon name="copy" size={13} />Paste {clip.length === 1 ? 'field' : clip.length + ' fields'}</button>}
            </div>
          </aside>
          {ghost && <div className="ep-ghost" style={{ left: ghost.x - ghost.w / 2, top: ghost.y - ghost.h / 2, width: ghost.w, height: ghost.h, '--c': color(activeId) }}><FieldPreview type={ghost.type} name={activeSigner?.name} /></div>}
          <div className={'ep-viewer' + (placing ? ' placing' : '') + (ghost ? ' dropping' : '')} ref={viewer}>
            <div className="ep-vbar">
              <span className="dim">{pages ? `${pages.length} page${pages.length === 1 ? '' : 's'} · ${fields.length} field${fields.length === 1 ? '' : 's'}` : ''}</span>
              <span className="grow" />
              {multi
                ? <Menu className="btn sm" icon="upload" label={replacing ? 'Replacing…' : 'Replace a document'} title="Upload a new PDF for one document and keep its fields" items={srcs.filter((x) => x.kind !== 'env').map((x) => ({ label: info(x).label, onClick: () => { setReplaceKey(x.key); setTimeout(() => fileRef.current?.click(), 0); } }))} />
                : <button className="btn sm" id="esign-replace" disabled={replacing || !pages} onClick={() => { setReplaceKey(src?.key); fileRef.current?.click(); }} title="Upload a new PDF and keep the fields where they are"><Icon name="upload" size={13} />{replacing ? 'Replacing…' : 'Replace document'}</button>}
              <input ref={fileRef} type="file" hidden accept=".pdf" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) replaceDoc(f); }} />
            </div>
            {error ? <div className="banner">{error}</div> : !pages ? <div className="empty big">Loading document…</div> : pages.map((pg, i) => (
              <div key={i} className="ep-pagewrap">
                {multi && pg.local === 0 && <div className="ep-dochead"><span className="order-n">{srcs.findIndex((x) => x.key === pg.key) + 1}</span>{pg.label}</div>}
                <div className="ep-page" data-page={i} style={{ aspectRatio: `${pg.w} / ${pg.h}` }} onClick={(e) => place(i, e)} onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); lastPt.current = { page: i, fx: (e.clientX - b.left) / b.width, fy: (e.clientY - b.top) / b.height }; }} onPointerLeave={() => { lastPt.current = null; }}>
                  <PageCanvas pg={pg.pg} />
                  {fields.filter((f) => f.page === i).map((f) => {
                    const sg = signers.find((x) => x.id === f.signerId);
                    return (
                      <div key={f.id} className={'ep-field' + (sel.includes(f.id) ? ' sel' : '')} data-type={f.type} style={{ left: f.x * 100 + '%', top: f.y * 100 + '%', width: f.w * 100 + '%', height: f.h * 100 + '%', '--c': color(f.signerId) }} onPointerDown={(e) => drag(f, e, 'move')} onClick={(e) => e.stopPropagation()} title={`${FIELD_TYPES[f.type].label} · ${sg?.name || ''}`}>
                        <span className="ep-tag"><Icon name={TOOL_ICON[f.type]} size={10} stroke={2.4} />{TAG[f.type]}{sg?.name ? ' · ' + sg.name.split(' ')[0] : ''}</span>
                        <FieldPreview type={f.type} name={sg?.name} />
                        <span className="ep-resize" onPointerDown={(e) => drag(f, e, 'resize')} />
                      </div>
                    );
                  })}
                </div>
                <div className="dim ep-pnum">{multi ? `${pg.label} · page ${pg.local + 1} · ${i + 1} of ${pages.length} total` : `Page ${i + 1} of ${pages.length}`}</div>
              </div>
            ))}
          </div>
          <aside className="ep-side right">
            {selList.length > 0 ? (() => { const f = selList[0]; const same = selList.every((x) => x.signerId === f.signerId); return (
              <div className="ep-sec">
                <div className="ep-h">{selList.length === 1 ? FIELD_TYPES[f.type].label : `${selList.length} fields selected`}</div>
                <label className="field"><span>Recipient</span><select className="input sm" aria-label="Field signer" value={same ? f.signerId : ''} onChange={(e) => setFields(fields.map((x) => (sel.includes(x.id) ? { ...x, signerId: e.target.value } : x)))}>{!same && <option value="">Mixed</option>}{signers.map((x, i) => <option key={x.id} value={x.id}>{x.name || `Signer ${i + 1}`}</option>)}</select></label>
                {selList.length === 1 && (f.type === 'text' || f.type === 'checkbox') && <label className="row" style={{ gap: 6, marginTop: 10 }}><input type="checkbox" checked={f.required} onChange={(e) => setFields(fields.map((x) => (x.id === f.id ? { ...x, required: e.target.checked } : x)))} />Required</label>}
                {selList.length === 1 && FIELD_TYPES[f.type].auto && <div className="dim" style={{ fontSize: 12.5, marginTop: 8 }}>Filled in automatically when they sign.</div>}
                {selList.length === 1 && <div className="dim" style={{ fontSize: 12.5, marginTop: 8 }}>{multi && pages?.[f.page] ? `${pages[f.page].label} · page ${pages[f.page].local + 1}` : `Page ${f.page + 1}`}</div>}
                <div className="ep-sel-acts">
                  <button className="btn sm" id="ep-copy" onClick={copySel}><Icon name="copy" size={13} />Copy</button>
                  <button className="btn sm" id="ep-dup" onClick={duplicate}><Icon name="plus" size={13} />Duplicate</button>
                  {pages?.length > 1 && <button className="btn sm" id="ep-every" onClick={toEveryPage} title="Same field, same spot, on every page — handy for initials"><Icon name="list" size={13} />Every page</button>}
                  <button className="btn sm ghost" onClick={removeSel}><Icon name="trash" size={13} />Delete</button>
                </div>
                <div className="dim ep-keys"><b>⌘/Ctrl C</b> copy · <b>⌘/Ctrl V</b> paste at the mouse · <b>⌘/Ctrl D</b> duplicate · arrows nudge · Shift-click to select more</div>
              </div>); })() : (
              <div className="ep-sec">
                <div className="ep-h">Pages</div>
                <div className="thumbs">{(pages || []).map((pg, i) => { const n = fields.filter((f) => f.page === i).length; return (
                  <button key={i} className="thumb" onClick={() => jumpTo(i)} aria-label={'Go to page ' + (i + 1)}>
                    <span className="thumb-pg" style={{ aspectRatio: `${pg.w} / ${pg.h}` }}><PageCanvas pg={pg.pg} /></span>
                    <span className="dim">{i + 1}{n ? ` · ${n} field${n === 1 ? '' : 's'}` : ''}</span>
                  </button>); })}</div>
              </div>
            )}
            {fieldProblems.length > 0 && fields.length > 0 && <div className="ep-sec ep-problems">{fieldProblems.slice(0, 3).map((p) => <div key={p}>{p}</div>)}</div>}
          </aside>
        </div>
      )}

      {step === 'review' && (
        <div className="ep-scroll"><div className="wz wide">
          <h2 className="wz-h">Review and send</h2>
          <div className="rv">
            <div className="panel rv-msg">
              <div className="ep-h">Message to recipients</div>
              <label className="field"><span>Email subject</span><input className="input" id="rv-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={defaultSubject} maxLength={200} /></label>
              <label className="field"><span>Email message</span><textarea className="input" aria-label="Message to signers" style={{ minHeight: 120 }} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Optional — e.g. Please sign tonight so we can deliver the offer." maxLength={1000} /></label>
              <div className="dim" style={{ fontSize: 12.5 }}>Emails come from Tatka Realty Signings. Replies go to you.</div>
            </div>
            <div className="rv-sum">
              <div className="panel">
                <div className="ep-h">Document</div>
                <div className="row" style={{ gap: 10, alignItems: 'center' }}>
                  <div className="wz-thumb sm">{pages && <PageCanvas pg={pages[0].pg} />}</div>
                  <div className="grow" style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: 'block' }}>{name || srcName}</b><span className="dim">{srcName} · {pages?.length || '…'} page{pages?.length === 1 ? '' : 's'} · {fields.length} field{fields.length === 1 ? '' : 's'}</span></div>
                  <button className="linkish" onClick={() => setStep('docs')}>Edit</button>
                </div>
                {multi && <div className="rv-docs">{srcs.map((x, i) => { const l = layout.current.find((y) => y.key === x.key); return <div key={x.key} className="dim"><span className="order-n">{i + 1}</span> {info(x).label}{l ? ` · ${l.count} page${l.count === 1 ? '' : 's'}` : ''}</div>; })}</div>}
                <div className="dim rv-file">{multi ? 'Each document is signed in one go, then filed on its own as set in step 1' : src?.kind === 'doc' && docTx ? <>Signed copy goes into <b>{doc.name}</b> · {docTx.name}</> : fileTo?.txId ? <>Signed copy will be filed in <b>{(s.transactions || []).find((t) => t.id === fileTo.txId)?.name}</b></> : 'Signed copy will wait under Needs filing'}</div>
              </div>
              <div className="panel">
                <div className="ep-h row" style={{ alignItems: 'center' }}><span className="grow">Recipients{ordered ? ' · in order' : ''}</span><button className="linkish" onClick={() => setStep('recipients')}>Edit</button></div>
                <div className="rv-list">{[...recips].sort((a, b) => (a.action === 'cc') - (b.action === 'cc') || (ordered ? a.order - b.order : 0)).map((x) => { const si = signers.findIndex((g) => g.id === x.id); const n = fields.filter((f) => f.signerId === x.id).length; return (
                  <div key={x.id} className="rv-r" style={{ '--c': x.action === 'sign' ? SIGNER_COLORS[si % SIGNER_COLORS.length] : 'var(--line-2)' }}>
                    {ordered && <span className="order-n">{x.action === 'sign' ? x.order : '—'}</span>}
                    <span className="ep-dot" />
                    <span className="grow" style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: 'block' }}>{x.name}</b><span className="dim ellipsis" style={{ display: 'block' }}>{x.email}</span></span>
                    <span className="dim rv-act">{x.action === 'cc' ? 'Receives a copy' : `Needs to sign · ${n} field${n === 1 ? '' : 's'}`}</span>
                  </div>); })}</div>
              </div>
              {stepProblems.review.length > 0 && <div className="wz-problems">{stepProblems.review.slice(0, 4).map((p) => <div key={p}>{p}</div>)}</div>}
            </div>
          </div>
        </div></div>
      )}
    </div>
  );
}

// A name or email box that suggests people from your CRM as you type.
function PeopleInput({ label, placeholder, type, value, onChange, onPick, directory }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const q = String(value || '').trim().toLowerCase();
  const list = !open || q.length < 2 ? [] : directory
    .map((g) => { const n = g.name.toLowerCase(), e = g.email.toLowerCase(); const score = n.startsWith(q) || e.startsWith(q) ? 0 : n.split(/\s+/).some((w) => w.startsWith(q)) ? 1 : n.includes(q) || e.includes(q) ? 2 : 9; return [score, g]; })
    .filter(([sc]) => sc < 9).sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name)).slice(0, 6).map(([, g]) => g);
  const pick = (g) => { onPick(g); setOpen(false); };
  return (
    <span className="pi">
      <input className="input" aria-label={label} placeholder={placeholder} type={type || 'text'} value={value} autoComplete="off"
        onChange={(e) => { onChange(e.target.value); setOpen(true); setHi(0); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => { if (!list.length) return; if (e.key === 'ArrowDown') { e.preventDefault(); setHi((hi + 1) % list.length); } else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((hi - 1 + list.length) % list.length); } else if (e.key === 'Enter') { e.preventDefault(); pick(list[hi]); } else if (e.key === 'Escape') setOpen(false); }} />
      {list.length > 0 && (
        <span className="pi-list" role="listbox">
          {list.map((g, i) => (
            <button type="button" key={g.email} role="option" aria-selected={i === hi} className={'pi-opt' + (i === hi ? ' on' : '')} onMouseDown={(e) => { e.preventDefault(); pick(g); }} onMouseEnter={() => setHi(i)}>
              <b>{g.name}</b><span className="dim">{g.email}</span>{(g.role || g.sub) && <span className="pi-sub">{[g.role, g.sub].filter(Boolean).filter((v, j, a) => a.indexOf(v) === j).join(' · ')}</span>}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

// Step 1 without a document yet: drop a PDF or pick one from a transaction file.
function DocPicker({ onFile, onDoc, txId, compact }) {
  const { s } = useApp();
  const [drag, setDrag] = useState(false);
  const [srcTx, setSrcTx] = useState(txId || '');
  const [open, setOpen] = useState(!compact);
  const ref = useRef(null);
  const txs = (s.transactions || []).filter((t) => t.status !== 'Cancelled');
  const docs = (s.docs || []).filter((d) => d.txId === srcTx && isPdf(d.versions.at(-1)) && !d.versions.at(-1)?.signed);
  const input = <input ref={ref} id="nsr-file" type="file" accept=".pdf,application/pdf" multiple hidden onChange={(e) => { onFile([...(e.target.files || [])]); e.target.value = ''; }} />;
  if (compact && !open) {
    return (
      <div className={'wz-addmore' + (drag ? ' over' : '')} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); onFile([...(e.dataTransfer.files || [])]); }}>
        <Icon name="plus" size={15} /><span className="grow">Add another document <span className="dim">— drop PDFs here</span></span>
        <button className="btn sm" onClick={() => ref.current?.click()} id="wz-add-file"><Icon name="upload" size={13} />Upload</button>
        <button className="btn sm ghost" onClick={() => setOpen(true)} id="wz-add-tx">From a transaction</button>
        {input}
      </div>
    );
  }
  return (
    <div className={'wz-pick' + (compact ? ' compact' : '')}>
      <div className={'dropzone big' + (drag ? ' over' : '')} onClick={() => ref.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); onFile([...(e.dataTransfer.files || [])]); }}>
        <Icon name="upload" size={26} />
        <b>Drop PDFs here</b>
        <span className="dim">or</span>
        <span className="btn primary sm">Upload</span>
        <span className="dim" style={{ fontSize: 12 }}>Add one or several — up to 50 MB each</span>
        {input}
      </div>
      <div className="wz-fromtx panel">
        <div className="ep-h row" style={{ alignItems: 'center' }}><span className="grow">Or use a transaction file</span>{compact && <button className="icon-btn xs" aria-label="Close" onClick={() => setOpen(false)}><Icon name="x" size={12} /></button>}</div>
        <select id="nsr-tx" className="input" value={srcTx} onChange={(e) => setSrcTx(e.target.value)}><option value="">Pick a transaction…</option>{txs.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        {srcTx && (docs.length ? <div className="wz-docs">{docs.map((d) => (
          <button key={d.id} className="wz-docbtn" data-doc={d.id} onClick={() => onDoc(d)}><Icon name="note" size={15} /><span className="grow" style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: 'block' }}>{d.name}</b><span className="dim ellipsis" style={{ display: 'block' }}>{d.versions.at(-1).fileName}</span></span><Icon name="plus" size={14} /></button>
        ))}</div> : <div className="dim" style={{ marginTop: 8 }}>No unsigned PDFs in this file.</div>)}
      </div>
    </div>
  );
}
