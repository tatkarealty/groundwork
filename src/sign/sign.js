// The page a client sees when they open a signing link. No account needed;
// the link itself identifies them. Plain JS so it loads fast on phones.
// Works like DocuSign: agree, then a yellow tab walks you from field to field, then Finish.
import { disclosure } from '../esigndata.js';

const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
// Links look like /sign/<token>, or /o/<company>/sign/<token> for other companies.
const PATH = /^(\/o\/[^/]+)?\/sign\/([^/?#]+)/.exec(location.pathname) || [];
const token = PATH[2] || '';
const API = (PATH[1] || '') + '/sign/api/' + token;
// Links in the signing email carry ?via=<key>: opening one proves the signer got our email,
// so no code is needed. Texted or copied links don't have it, so those ask for the code.
const VIA = new URLSearchParams(location.search).get('via') || '';
if (VIA) { try { history.replaceState(null, '', location.pathname); } catch {} }
const app = document.getElementById('app');
const docLabel = document.getElementById('doc-name');
const topEnd = document.getElementById('top-end');

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'className') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}
const svg = (d, size = 26, sw = 2.4) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', sw); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
const CHECK = 'M5 12l5 5 9-10', X = 'M6 6l12 12M18 6 6 18', CLOCK = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', DOWN = 'M12 5v14M19 12l-7 7-7-7', LOCK = 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3';
const show = (...kids) => { app.replaceChildren(...kids); window.scrollTo(0, 0); };
const setTop = (...kids) => topEnd.replaceChildren(...kids);

// Proof the signer typed the emailed code, kept for this browser tab only.
const VT_KEY = 'gw-vt:' + token;
const getVt = () => { try { return sessionStorage.getItem(VT_KEY) || ''; } catch { return window.__vt || ''; } };
const setVt = (v) => { try { sessionStorage.setItem(VT_KEY, v); } catch { window.__vt = v; } };
async function api(path, body) {
  const headers = { 'X-Sign-Verify': getVt(), ...(body ? { 'Content-Type': 'application/json' } : {}) };
  const r = await fetch(API + path, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Check your connection and try again.');
  return d;
}

function message(icon, title, lines, extra, tone) {
  setTop();
  show(h('div', { className: 'wrap' }, h('div', { className: 'card center' },
    icon && h('div', { className: 'big-ic ' + (tone || (icon === X ? 'bad' : 'good')) }, svg(icon)),
    h('h1', {}, title), ...lines.filter(Boolean).map((l) => h('p', { className: 'muted' }, l)), extra || null),
  h('div', { className: 'secure' }, svg(LOCK, 13, 2), ' Secured by Groundwork e-sign')));
}
// The signed copy and, for newer signings, the Certificate of Completion as its own file.
const download = (cert = true) => h('div', { className: 'dl-row' }, h('a', { className: 'btn primary lg', href: API + '/download', id: 'download' }, 'Download signed copy'), cert ? h('a', { className: 'btn lg', href: API + '/certificate', id: 'download-cert' }, 'Download certificate') : null);

let info;
async function start() {
  if (VIA && !getVt()) { try { const r = await api('/email-link', { key: VIA }); if (r.vt) setVt(r.vt); } catch {} }
  try { info = await api(''); } catch (e) { return message(X, 'This link isn’t working', [e.message]); }
  docLabel.textContent = info.name;
  document.title = 'Sign: ' + info.name;
  if (info.status === 'voided') return message(X, 'This request was cancelled', [`${info.sender.name} cancelled this signing request.`, info.voidReason ? 'Reason: ' + info.voidReason : '']);
  if (info.status === 'declined') return message(X, 'This request was declined', ['Someone declined to sign, so this request is closed. The sender has been notified.']);
  if (info.status === 'completed') return message(CHECK, 'Everyone has signed', [`${info.name} is complete. Download your copy and its Certificate of Completion and keep them for your records.`], download(!!info.cert));
  if (info.signer.status === 'signed') return message(CHECK, 'You’re done — thanks!', ['Your signature has been recorded. Once everyone signs, you’ll get an email with the completed copy, and you can download it from this same link.'], othersList(info.others));
  if (info.needsCode) return codeView();
  if (info.waitingFor) return message(CLOCK, 'It’s not your turn yet', [`${info.waitingFor.join(' and ')} need${info.waitingFor.length === 1 ? 's' : ''} to sign first.`, 'We’ll email you as soon as it’s your turn. You can close this page.'], null, 'blue');
  return signView();
}
function othersList(others) {
  if (!others?.length) return null;
  return h('ul', { className: 'others' }, others.map((o) => h('li', {}, h('span', {}, o.name), h('span', { className: o.status === 'signed' ? 'ok' : 'muted' }, o.status === 'signed' ? 'Signed' : 'Waiting'))));
}

/* ---------- confirm it's you ---------- */
function codeView() {
  setTop();
  const err = h('div');
  const inp = h('input', { className: 'input code-in', id: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '••••••', 'aria-label': '6-digit code' });
  const send = h('button', { className: 'btn primary lg', id: 'send-code' }, 'Email me a code');
  const go = h('button', { className: 'btn primary lg', id: 'verify-code', disabled: true }, 'Continue');
  const step2 = h('div', { hidden: true }, h('p', { className: 'muted', id: 'code-sent' }), inp, err, go, h('p', { className: 'small muted', style: { marginTop: '14px' } }, 'No email? Check spam, or ', h('button', { className: 'linkbtn', type: 'button', id: 'resend-code', onclick: () => sendCode() }, 'send a new code'), '.'));
  const step1 = h('div', {}, h('p', { className: 'muted' }, `To keep this secure, we’ll email a 6-digit code to ${info.signer.email}. Only you can sign with it.`), err.cloneNode(), send);
  const sendCode = async () => {
    send.disabled = true; err.replaceChildren();
    try { const r = await api('/code', {}); step1.hidden = true; step2.hidden = false; step2.querySelector('#code-sent').textContent = `We emailed a code to ${r.to || info.signer.email}. Enter it below.`; inp.focus(); }
    catch (e) { (step1.hidden ? err : step1.lastChild.previousSibling).replaceChildren(h('div', { className: 'err' }, e.message)); }
    send.disabled = false;
  };
  send.addEventListener('click', sendCode);
  inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); go.disabled = inp.value.length !== 6; if (inp.value.length === 6) go.click(); });
  go.addEventListener('click', async () => {
    go.disabled = true; err.replaceChildren();
    try { const r = await api('/verify', { code: inp.value }); setVt(r.vt); start(); }
    catch (e) { err.replaceChildren(h('div', { className: 'err' }, e.message)); go.disabled = false; inp.select(); }
  });
  show(h('div', { className: 'wrap' }, h('div', { className: 'card center' },
    h('div', { className: 'big-ic blue' }, svg(LOCK)),
    h('h1', {}, 'Confirm it’s you'),
    h('p', { className: 'muted' }, `${info.sender.name} sent you “${info.name}” to sign.`),
    step1, step2),
  h('div', { className: 'secure' }, svg(LOCK, 13, 2), ' Secured by Groundwork e-sign')));
}

/* ---------- decline ---------- */
function declineView() {
  const ta = h('textarea', { className: 'input', id: 'decline-reason', placeholder: 'Let the sender know why' });
  const err = h('div');
  const btn = h('button', { className: 'btn danger', id: 'decline-go' }, 'Decline to sign');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try { await api('/decline', { reason: ta.value }); message(X, 'You declined to sign', ['The sender has been notified.']); } catch (e) { err.replaceChildren(h('div', { className: 'err' }, e.message)); btn.disabled = false; }
  });
  setTop();
  show(h('div', { className: 'wrap' }, h('div', { className: 'card' }, h('h1', {}, 'Decline to sign?'), h('p', { className: 'muted' }, 'This closes the request for everyone. The sender can fix it and send a new one.'), ta, err,
    h('div', { className: 'foot' }, h('button', { className: 'btn ghost', onclick: () => start() }, 'Go back'), btn))));
}

/* ---------- pdf.js ---------- */
let pdfjsP;
function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return (pdfjsP ||= new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = CDN + 'pdf.min.js';
    s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdf.worker.min.js'; res(window.pdfjsLib); };
    s.onerror = () => { pdfjsP = null; rej(new Error('The document viewer didn’t load. Check your connection and refresh.')); };
    document.head.append(s);
  }));
}

/* ---------- signing ---------- */
const state = { sig: null, init: null, values: {}, started: false };
let fieldEls = [];

function otherActions() {
  const wrap = h('div', { className: 'menu-wrap' });
  const btn = h('button', { className: 'btn ghost dark', id: 'other-actions', 'aria-haspopup': 'menu' }, 'Other actions ', svg('M6 9l6 6 6-6', 14, 2));
  const menu = h('div', { className: 'menu', role: 'menu', hidden: true },
    h('button', { role: 'menuitem', id: 'decline', onclick: () => { menu.hidden = true; declineView(); } }, 'Decline to sign'),
    h('a', { role: 'menuitem', href: info.pdfUrl, target: '_blank', rel: 'noopener' }, 'View the PDF'),
    h('button', { role: 'menuitem', onclick: () => { menu.hidden = true; disclosureModal(); } }, 'Electronic record and signature disclosure'));
  btn.addEventListener('click', (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; });
  document.addEventListener('click', () => { menu.hidden = true; });
  wrap.append(btn, menu);
  return wrap;
}

async function signView() {
  const finish = h('button', { className: 'btn primary', id: 'finish', disabled: true }, 'Finish');
  setTop(otherActions(), finish);
  const prog = h('div', { className: 'prog' });
  const bar = h('div', { className: 'pbar' }, h('i'));
  const viewer = h('div', { className: 'viewer' }, h('div', { className: 'muted loading' }, 'Loading document…'));
  const guide = h('button', { className: 'guide', id: 'next-field', hidden: true }, h('span', {}, 'Start'));
  const consentBox = info.consented ? null : consentBanner(() => { consentBox.remove(); main.classList.remove('locked'); state.started = false; update(); guide.focus(); });
  const main = h('div', { className: 'signing' + (info.consented ? '' : ' locked') });
  const status = h('div', { className: 'bar2' }, h('div', { className: 'bar2-in' }, prog, bar));
  main.append(status, viewer);
  show(...[consentBox, main].filter(Boolean));

  const required = () => info.fields.filter((f) => f.type !== 'date' && f.type !== 'name' && (f.required || f.type === 'signature' || f.type === 'initials'));
  const todo = () => required().filter((f) => !isDone(f));
  // Move the yellow tab next to the next field that still needs something.
  const placeGuide = () => {
    const t = todo()[0];
    const fe = t && fieldEls.find((x) => x.f.id === t.id);
    if (!fe || main.classList.contains('locked')) { guide.hidden = true; return; }
    guide.hidden = false;
    guide.firstChild.textContent = state.started ? (t.type === 'signature' ? 'Sign' : t.type === 'initials' ? 'Initial' : 'Next') : 'Start';
    fe.el.parentElement.append(guide);
    guide.style.top = `calc(${(t.y + t.h / 2) * 100}% - 17px)`;
  };
  const update = () => {
    const req = required();
    const left = todo().length;
    const doneN = req.length - left;
    prog.replaceChildren(main.classList.contains('locked') ? h('span', {}, 'Review the document, then agree to continue') : left ? h('span', {}, h('b', {}, `${doneN} of ${req.length}`), ' required fields complete') : h('span', { className: 'allset' }, svg(CHECK, 15, 3), h('b', {}, ' All set'), ' — click Finish to complete'));
    bar.firstChild.style.width = (req.length ? (doneN / req.length) * 100 : 100) + '%';
    finish.disabled = left > 0 || main.classList.contains('locked');
    finish.classList.toggle('ready', !finish.disabled);
    for (const { f, el } of fieldEls) paint(f, el);
    placeGuide();
  };
  guide.addEventListener('click', async () => {
    const t = todo()[0];
    const fe = t && fieldEls.find((x) => x.f.id === t.id);
    if (!fe) return;
    fe.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    fe.el.classList.add('focus'); setTimeout(() => fe.el.classList.remove('focus'), 1400);
    if (state.started || t.type === 'signature' || t.type === 'initials') {
      if (t.type === 'signature' || t.type === 'initials') await fe.act?.();
      else fe.el.querySelector('input')?.focus({ preventScroll: true });
    }
    state.started = true; update();
  });
  finish.addEventListener('click', async () => {
    finish.disabled = true; finish.textContent = 'Finishing…';
    try {
      const values = {};
      for (const f of info.fields) values[f.id] = f.type === 'signature' || f.type === 'initials' ? !!state.values[f.id] : state.values[f.id];
      const r = await api('/finish', { values, signature: state.sig, initials: state.init });
      if (r.status === 'completed') message(CHECK, 'Everyone has signed', ['You were the last signer. Download your completed copy and its Certificate of Completion. We’ve also emailed both to you.'], download());
      else message(CHECK, 'You’re done — thanks!', ['Your signature has been recorded. Once everyone signs, you’ll get an email with the completed copy.'], othersList(info.others));
    } catch (e) { alertBox(e.message); finish.disabled = false; finish.textContent = 'Finish'; }
  });

  try {
    const lib = await loadPdfJs();
    const bytes = await fetch(info.pdfUrl).then((r) => { if (!r.ok) throw new Error('The document didn’t load. Refresh to try again.'); return r.arrayBuffer(); });
    const pdf = await lib.getDocument({ data: bytes, isEvalSupported: false }).promise;
    viewer.replaceChildren();
    const width = Math.min(880, document.documentElement.clientWidth - 24);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    fieldEls = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const v1 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: (width / v1.width) * dpr });
      const canvas = h('canvas', { width: Math.floor(vp.width), height: Math.floor(vp.height) });
      const box = h('div', { className: 'page', style: { maxWidth: width + 'px', aspectRatio: `${v1.width} / ${v1.height}` } }, canvas);
      viewer.append(box, h('div', { className: 'pnum' }, `Page ${i} of ${pdf.numPages}`));
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      const pxH = width * (v1.height / v1.width);
      for (const f of info.fields.filter((x) => x.page === i - 1)) {
        const el = h('div', { className: 'f', 'data-type': f.type, style: { left: f.x * 100 + '%', top: f.y * 100 + '%', width: f.w * 100 + '%', height: f.h * 100 + '%', fontSize: Math.max(9, Math.min(16, f.h * pxH * 0.68)) + 'px' } });
        const fe = { f, el };
        fe.act = build(f, el, () => { state.started = true; update(); });
        box.append(el); fieldEls.push(fe);
      }
    }
    update();
  } catch (e) { viewer.replaceChildren(h('div', { className: 'err' }, e.message)); }
}

// The DocuSign-style banner: read the disclosure, check the box, continue.
function consentBanner(onDone) {
  const box = h('input', { type: 'checkbox', id: 'agree' });
  const go = h('button', { className: 'btn primary', disabled: true, id: 'continue' }, 'Continue');
  const err = h('div');
  box.addEventListener('change', () => { go.disabled = !box.checked; });
  go.addEventListener('click', async () => {
    go.disabled = true; err.replaceChildren();
    try { await api('/consent', { agree: true }); info.consented = true; onDone(); } catch (e) { err.replaceChildren(h('div', { className: 'err' }, e.message)); go.disabled = false; }
  });
  return h('div', { className: 'consent' }, h('div', { className: 'consent-in' },
    h('div', { className: 'consent-txt' },
      h('b', { className: 'consent-h' }, 'Please review and sign this document'),
      h('div', { className: 'muted' }, `${info.sender.name} sent you “${info.name}”.`),
      info.message ? h('div', { className: 'msg' }, info.message) : null,
      h('label', { className: 'agree', for: 'agree' }, box, h('span', {}, 'I agree to use ', h('button', { className: 'linkbtn', type: 'button', onclick: (e) => { e.preventDefault(); disclosureModal(); } }, 'electronic records and signatures'), '.')),
      err),
    h('div', { className: 'consent-go' }, go)),
  h('div', { className: 'consent-who muted' }, `Signing as ${info.signer.name} (${info.signer.email})`));
}

function disclosureModal() {
  const scrim = h('div', { className: 'scrim', onclick: (e) => { if (e.target === scrim) scrim.remove(); } }, h('div', { className: 'modal', role: 'dialog', 'aria-label': 'Electronic record and signature disclosure' },
    h('h2', {}, 'Electronic record and signature disclosure'), ...disclosure(info.sender).map((t) => h('p', { className: 'disc-p' }, t)),
    h('div', { className: 'foot' }, h('button', { className: 'btn primary', onclick: () => scrim.remove() }, 'Close'))));
  document.body.append(scrim);
}

function isDone(f) {
  if (f.type === 'date' || f.type === 'name') return true;
  if (f.type === 'checkbox') return !f.required || state.values[f.id] === true;
  if (f.type === 'text') return !f.required || !!(state.values[f.id] || '').trim();
  return !!state.values[f.id];
}

function build(f, el, update) {
  if (f.type === 'date') { el.classList.add('auto'); el.append(h('div', { className: 'txt' }, info.today)); return null; }
  if (f.type === 'name') { el.classList.add('auto'); el.append(h('div', { className: 'txt' }, info.signer.name)); return null; }
  if (f.type === 'text') { const inp = h('input', { type: 'text', maxlength: '300', 'aria-label': 'Text field', placeholder: f.required ? 'Required' : 'Optional' }); inp.addEventListener('input', () => { state.values[f.id] = inp.value; update(); }); el.append(inp); return null; }
  if (f.type === 'checkbox') { const cb = h('input', { type: 'checkbox', 'aria-label': 'Checkbox' }); cb.addEventListener('change', () => { state.values[f.id] = cb.checked; update(); }); el.append(cb); return null; }
  el.setAttribute('role', 'button'); el.setAttribute('tabindex', '0');
  const act = async (toggle) => {
    if (toggle && state.values[f.id]) { state.values[f.id] = false; update(); return; }
    if (state.values[f.id]) return;
    const need = f.type === 'signature' ? 'sig' : 'init';
    if (!state[need]) { const ok = await adopt(f.type); if (!ok) return; }
    state.values[f.id] = true; update();
  };
  el.addEventListener('click', () => act(true));
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(true); } });
  return () => act(false);
}

function paint(f, el) {
  if (f.type !== 'signature' && f.type !== 'initials') {
    if (f.type === 'text' || f.type === 'checkbox') { el.classList.toggle('todo', !isDone(f)); el.classList.toggle('opt', !f.required); el.classList.toggle('done', isDone(f)); }
    return;
  }
  const done = !!state.values[f.id];
  el.className = 'f ' + (done ? 'done' : 'todo');
  el.replaceChildren(done ? h('img', { src: f.type === 'signature' ? state.sig : state.init, alt: f.type === 'signature' ? 'Your signature' : 'Your initials' }) : h('span', { className: 'lab' }, f.type === 'signature' ? 'Sign' : 'Initial', svg(DOWN, 11)));
  el.title = done ? 'Click to remove' : f.type === 'signature' ? 'Click to sign' : 'Click to initial';
}

function alertBox(msg) {
  const scrim = h('div', { className: 'scrim' }, h('div', { className: 'modal' }, h('h2', {}, 'Couldn’t finish'), h('p', {}, msg), h('div', { className: 'foot' }, h('button', { className: 'btn primary', onclick: () => scrim.remove() }, 'OK'))));
  document.body.append(scrim);
}

/* ---------- adopt signature ---------- */
const STYLES = ['"Dancing Script"', '"Great Vibes"', '"Caveat"', '"Allura"'].map((f) => f + ', "Brush Script MT", cursive');
let style = 0;
function trim(canvas) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const d = ctx.getImageData(0, 0, width, height).data;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (d[(y * width + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const pad = 6, w = Math.min(width, x1 - x0 + pad * 2), hh = Math.min(height, y1 - y0 + pad * 2);
  const out = document.createElement('canvas'); out.width = w; out.height = hh;
  out.getContext('2d').drawImage(canvas, Math.max(0, x0 - pad), Math.max(0, y0 - pad), w, hh, 0, 0, w, hh);
  return out.toDataURL('image/png');
}
function typed(text, w, hgt, font = STYLES[style]) {
  const c = document.createElement('canvas'); c.width = w; c.height = hgt;
  const ctx = c.getContext('2d');
  let size = hgt * 0.62;
  ctx.font = `${size}px ${font}`;
  while (size > 20 && ctx.measureText(text).width > w - 30) { size -= 4; ctx.font = `${size}px ${font}`; }
  ctx.fillStyle = '#0f1f54'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, hgt / 2);
  return c;
}
function pad(cls, hint) {
  const canvas = h('canvas');
  const wrap = h('div', { className: 'pad ' + cls }, canvas, h('span', { className: 'hint' }, hint), h('span', { className: 'line' }));
  let drawing = false, dirty = false, ctx;
  const size = () => { const r = canvas.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1; canvas.width = r.width * dpr; canvas.height = r.height * dpr; ctx = canvas.getContext('2d'); ctx.lineWidth = 2.6 * dpr; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0f1f54'; };
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * (canvas.width / r.width), (e.clientY - r.top) * (canvas.height / r.height)]; };
  canvas.addEventListener('pointerdown', (e) => { if (!ctx) size(); drawing = true; canvas.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y + 0.1); ctx.stroke(); dirty = true; wrap.classList.add('inked'); });
  canvas.addEventListener('pointermove', (e) => { if (!drawing) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); });
  const end = () => { drawing = false; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  const clear = h('button', { className: 'btn clear', type: 'button' }, 'Clear');
  clear.addEventListener('click', () => { if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height); dirty = false; wrap.classList.remove('inked'); });
  wrap.append(clear);
  return { el: wrap, init: size, value: () => (dirty ? trim(canvas) : null) };
}

function adopt(kind) {
  const needSig = info.fields.some((f) => f.type === 'signature');
  const needInit = info.fields.some((f) => f.type === 'initials');
  const parts = info.signer.name.trim().split(/\s+/);
  const nameIn = h('input', { className: 'input', id: 'adopt-name', value: info.signer.name, maxlength: '80' });
  const initIn = h('input', { className: 'input', id: 'adopt-init', value: parts.map((p) => p[0] || '').join('').toUpperCase().slice(0, 4), maxlength: '5' });
  const choices = h('div', { className: 'styles', role: 'radiogroup', 'aria-label': 'Signature style' });
  const drawSig = pad('', 'Draw your signature'), drawInit = pad('small', 'Draw your initials');
  let mode = 'type';
  const repaint = () => {
    choices.replaceChildren(...STYLES.map((font, i) => {
      const opt = h('button', { type: 'button', role: 'radio', 'aria-checked': String(i === style), className: 'style' + (i === style ? ' on' : ''), onclick: () => { style = i; repaint(); } },
        h('span', { className: 'radio' }),
        needSig && nameIn.value.trim() ? h('span', { className: 'st-sig' }, typed(nameIn.value.trim(), 700, 160, font)) : null,
        needInit && initIn.value.trim() ? h('span', { className: 'st-init' }, typed(initIn.value.trim(), 260, 160, font)) : null);
      return opt;
    }));
  };
  nameIn.addEventListener('input', repaint); initIn.addEventListener('input', repaint);
  Promise.all(STYLES.map((f) => document.fonts?.load('60px ' + f.split(',')[0]))).then(repaint, repaint);
  repaint();
  const fieldsRow = h('div', { className: 'row' }, h('label', {}, h('span', {}, 'Full name'), nameIn), needInit ? h('label', { style: { maxWidth: '130px' } }, h('span', {}, 'Initials'), initIn) : null);
  const typeBox = h('div', {}, h('div', { className: 'muted small', style: { margin: '12px 0 6px' } }, 'Pick a style'), choices);
  const drawBox = h('div', { style: { display: 'none' } }, needSig ? h('div', { className: 'padlab' }, h('span', {}, 'Signature'), drawSig.el) : null, needInit ? h('div', { className: 'padlab', style: { marginTop: '10px' } }, h('span', {}, 'Initials'), drawInit.el) : null);
  const tType = h('button', { className: 'on', type: 'button' }, 'Choose a style'), tDraw = h('button', { type: 'button' }, 'Draw');
  tType.addEventListener('click', () => { mode = 'type'; tType.className = 'on'; tDraw.className = ''; typeBox.style.display = ''; drawBox.style.display = 'none'; });
  tDraw.addEventListener('click', () => { mode = 'draw'; tDraw.className = 'on'; tType.className = ''; typeBox.style.display = 'none'; drawBox.style.display = ''; requestAnimationFrame(() => { drawSig.init(); drawInit.init(); }); });
  const err = h('div');
  return new Promise((resolve) => {
    const close = (v) => { scrim.remove(); document.removeEventListener('keydown', esc); resolve(v); };
    const esc = (e) => { if (e.key === 'Escape') close(false); };
    document.addEventListener('keydown', esc);
    const ok = h('button', { className: 'btn primary', id: 'adopt-go' }, 'Adopt and sign');
    ok.addEventListener('click', () => {
      let sig = null, init = null;
      if (mode === 'type') { if (!nameIn.value.trim()) { err.replaceChildren(h('div', { className: 'err' }, 'Type your name.')); return; } if (needSig) sig = trim(typed(nameIn.value.trim(), 900, 200)); if (needInit) init = trim(typed(initIn.value.trim() || parts.map((p) => p[0]).join(''), 360, 200)); }
      else { if (needSig) sig = drawSig.value(); if (needInit) init = drawInit.value(); }
      if ((needSig && !sig) || (needInit && !init)) { err.replaceChildren(h('div', { className: 'err' }, needSig && !sig ? 'Add your signature.' : 'Add your initials.')); return; }
      state.sig = sig; state.init = init; close(true);
    });
    const scrim = h('div', { className: 'scrim' }, h('div', { className: 'modal adopt', role: 'dialog', 'aria-label': 'Adopt your signature' },
      h('h2', {}, kind === 'initials' && !needSig ? 'Adopt your initials' : 'Adopt your signature'),
      h('p', { className: 'muted small', style: { marginTop: '-6px' } }, 'Confirm your name and initials, then pick how your signature looks.'),
      fieldsRow, h('div', { className: 'tabs' }, tType, tDraw), typeBox, drawBox, err,
      h('p', { className: 'legal' }, 'By clicking Adopt and sign, I agree that this signature and these initials are the electronic representation of my signature and initials for all purposes when I use them on documents, just the same as a pen-and-paper signature.'),
      h('div', { className: 'foot' }, h('button', { className: 'btn ghost', onclick: () => close(false) }, 'Cancel'), ok)));
    document.body.append(scrim);
    ok.focus();
  });
}

start();
