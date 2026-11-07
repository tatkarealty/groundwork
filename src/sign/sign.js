// The page a client sees when they open a signing link. No account needed;
// the link itself identifies them. Plain JS so it loads fast on phones.
import { disclosure } from '../esigndata.js';

const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const token = location.pathname.split('/')[2] || '';
const API = '/sign/api/' + token;
const app = document.getElementById('app');
const docLabel = document.getElementById('doc-name');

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
const svg = (d, size = 26) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2.4'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
const CHECK = 'M5 12l5 5 9-10', X = 'M6 6l12 12M18 6 6 18';
const show = (...kids) => { app.replaceChildren(...kids); window.scrollTo(0, 0); };

async function api(path, body) {
  const r = await fetch(API + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Check your connection and try again.');
  return d;
}

function message(icon, title, lines, extra) {
  show(h('div', { className: 'wrap' }, h('div', { className: 'card' },
    icon && h('div', { className: 'big-ic' + (icon === X ? ' bad' : '') }, svg(icon)),
    h('h1', {}, title), ...lines.map((l) => h('p', { className: 'muted' }, l)), extra || null)));
}
const download = () => h('a', { className: 'btn primary', href: API + '/download', style: { display: 'inline-block', textDecoration: 'none', marginTop: '8px' } }, 'Download signed copy');

let info;
async function start() {
  try { info = await api(''); } catch (e) { return message(X, 'This link isn’t working', [e.message]); }
  docLabel.textContent = info.name;
  document.title = 'Sign: ' + info.name;
  if (info.status === 'voided') return message(X, 'This request was cancelled', [`${info.sender.name} cancelled this signing request.`, info.voidReason ? 'Reason: ' + info.voidReason : '']);
  if (info.status === 'declined') return message(X, 'This request was declined', ['Someone declined to sign, so this request is closed. The sender has been notified.']);
  if (info.status === 'completed') return message(CHECK, 'Everyone has signed', [`${info.name} is complete. Download your copy and keep it for your records.`], download());
  if (info.signer.status === 'signed') return message(CHECK, 'You’re done — thanks!', ['Your signature has been recorded. Once everyone signs, you can download the completed copy from this same link.'], othersList(info.others));
  if (!info.consented) return consent();
  return signView();
}
function othersList(others) {
  if (!others?.length) return null;
  return h('ul', { className: 'others' }, others.map((o) => h('li', {}, h('span', {}, o.name), h('span', { className: 'muted' }, o.status === 'signed' ? 'Signed' : 'Waiting'))));
}

/* ---------- consent ---------- */
function consent() {
  const box = h('input', { type: 'checkbox', id: 'agree' });
  const go = h('button', { className: 'btn primary', disabled: true, id: 'continue' }, 'Continue');
  const err = h('div');
  box.addEventListener('change', () => { go.disabled = !box.checked; });
  go.addEventListener('click', async () => {
    go.disabled = true; err.replaceChildren();
    try { await api('/consent', { agree: true }); info.consented = true; signView(); } catch (e) { err.replaceChildren(h('div', { className: 'err' }, e.message)); go.disabled = false; }
  });
  show(h('div', { className: 'wrap' }, h('div', { className: 'card' },
    h('h1', {}, 'Review and sign'),
    h('p', { className: 'muted' }, `${info.sender.name} sent you “${info.name}” to sign.`),
    info.message ? h('div', { className: 'msg' }, info.message) : null,
    h('div', { className: 'disc' }, h('p', {}, h('b', {}, 'Consent to do business electronically')), ...disclosure(info.sender).map((t) => h('p', {}, t))),
    h('label', { className: 'agree', for: 'agree' }, box, h('span', { style: { display: 'inline', color: 'inherit', fontSize: '15px' } }, 'I agree to use electronic records and signatures.')),
    err,
    h('div', { className: 'row', style: { justifyContent: 'space-between', alignItems: 'center' } }, h('button', { className: 'btn ghost', onclick: declineView }, 'Decline to sign'), go),
  ), h('div', { className: 'secure' }, `Signing as ${info.signer.name} (${info.signer.email}) · Every step is recorded with the time and your IP address`)));
}

/* ---------- decline ---------- */
function declineView() {
  const ta = h('textarea', { className: 'input', id: 'decline-reason', placeholder: 'Let the sender know why' });
  const err = h('div');
  const btn = h('button', { className: 'btn danger', id: 'decline-go' }, 'Decline');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try { await api('/decline', { reason: ta.value }); message(X, 'You declined to sign', ['The sender has been notified.']); } catch (e) { err.replaceChildren(h('div', { className: 'err' }, e.message)); btn.disabled = false; }
  });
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
const state = { sig: null, init: null, values: {} };
let fieldEls = [];

async function signView() {
  const prog = h('div', { className: 'prog' });
  const next = h('button', { className: 'btn', id: 'next-field' }, 'Next field');
  const finish = h('button', { className: 'btn primary', id: 'finish', disabled: true }, 'Finish');
  const viewer = h('div', { className: 'viewer' }, h('div', { className: 'muted', style: { padding: '40px' } }, 'Loading document…'));
  show(h('div', { className: 'bar2' }, prog, h('button', { className: 'btn ghost decline', onclick: declineView }, 'Decline'), next, finish), viewer);

  const todo = () => info.fields.filter((f) => !isDone(f) && (f.required || f.type === 'signature' || f.type === 'initials'));
  const update = () => {
    const req = info.fields.filter((f) => f.required);
    const left = todo().length;
    prog.replaceChildren(left ? h('span', {}, h('b', {}, `${req.length - req.filter((f) => !isDone(f)).length} of ${req.length}`), ' required fields') : h('span', {}, h('b', {}, 'All set'), ' — tap Finish'));
    finish.disabled = left > 0;
    for (const { f, el } of fieldEls) paint(f, el);
  };
  next.addEventListener('click', () => {
    const t = todo()[0] || info.fields[0];
    const fe = fieldEls.find((x) => x.f.id === t.id);
    if (!fe) return;
    fe.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    fe.el.classList.add('focus'); setTimeout(() => fe.el.classList.remove('focus'), 1400);
  });
  finish.addEventListener('click', async () => {
    finish.disabled = true; finish.textContent = 'Signing…';
    try {
      const values = {};
      for (const f of info.fields) values[f.id] = f.type === 'signature' || f.type === 'initials' ? !!state.values[f.id] : state.values[f.id];
      const r = await api('/finish', { values, signature: state.sig, initials: state.init });
      if (r.status === 'completed') message(CHECK, 'Everyone has signed', ['You were the last signer. Download your completed copy, which includes a Certificate of Completion.'], download());
      else message(CHECK, 'You’re done — thanks!', ['Your signature has been recorded. Once everyone signs, you can download the completed copy from this same link.'], othersList(info.others));
    } catch (e) { alertBox(e.message); finish.disabled = false; finish.textContent = 'Finish'; }
  });

  try {
    const lib = await loadPdfJs();
    const bytes = await fetch(info.pdfUrl).then((r) => { if (!r.ok) throw new Error('The document didn’t load. Refresh to try again.'); return r.arrayBuffer(); });
    const pdf = await lib.getDocument({ data: bytes, isEvalSupported: false }).promise;
    viewer.replaceChildren();
    const width = Math.min(900, document.documentElement.clientWidth - 24);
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
        build(f, el, update);
        box.append(el); fieldEls.push({ f, el });
      }
    }
    update();
  } catch (e) { viewer.replaceChildren(h('div', { className: 'err' }, e.message)); }
}

function isDone(f) {
  if (f.type === 'date' || f.type === 'name') return true;
  if (f.type === 'checkbox') return !f.required || state.values[f.id] === true;
  if (f.type === 'text') return !f.required || !!(state.values[f.id] || '').trim();
  return !!state.values[f.id];
}

function build(f, el, update) {
  if (f.type === 'date') { el.classList.add('auto'); el.append(h('div', { className: 'txt' }, info.today)); return; }
  if (f.type === 'name') { el.classList.add('auto'); el.append(h('div', { className: 'txt' }, info.signer.name)); return; }
  if (f.type === 'text') { const inp = h('input', { type: 'text', maxlength: '300', 'aria-label': 'Text field', placeholder: f.required ? 'Required' : '' }); inp.addEventListener('input', () => { state.values[f.id] = inp.value; update(); }); el.append(inp); return; }
  if (f.type === 'checkbox') { const cb = h('input', { type: 'checkbox', 'aria-label': 'Checkbox' }); cb.addEventListener('change', () => { state.values[f.id] = cb.checked; update(); }); el.append(cb); return; }
  el.setAttribute('role', 'button'); el.setAttribute('tabindex', '0');
  const act = async () => {
    if (state.values[f.id]) { state.values[f.id] = false; update(); return; }
    const need = f.type === 'signature' ? 'sig' : 'init';
    if (!state[need]) { const ok = await adopt(); if (!ok) return; }
    state.values[f.id] = true; update();
  };
  el.addEventListener('click', act);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
}

function paint(f, el) {
  if (f.type !== 'signature' && f.type !== 'initials') {
    if (f.type === 'text' || f.type === 'checkbox') { el.classList.toggle('todo', !isDone(f)); el.classList.toggle('opt', !f.required); el.classList.toggle('done', isDone(f)); }
    return;
  }
  const done = !!state.values[f.id];
  el.className = 'f ' + (done ? 'done' : 'todo');
  el.replaceChildren(done ? h('img', { src: f.type === 'signature' ? state.sig : state.init, alt: f.type === 'signature' ? 'Your signature' : 'Your initials' }) : h('span', { className: 'lab' }, f.type === 'signature' ? 'Sign' : 'Initial', svg('M12 5v14M19 12l-7 7-7-7', 11)));
  el.title = done ? 'Click to remove' : f.type === 'signature' ? 'Click to sign' : 'Click to initial';
}

function alertBox(msg) {
  const scrim = h('div', { className: 'scrim' }, h('div', { className: 'modal' }, h('h2', {}, 'Couldn’t finish'), h('p', {}, msg), h('div', { className: 'foot' }, h('button', { className: 'btn primary', onclick: () => scrim.remove() }, 'OK'))));
  document.body.append(scrim);
}

/* ---------- adopt signature ---------- */
const FONT = '"Dancing Script", "Brush Script MT", cursive';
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
function typed(text, w, hgt) {
  const c = document.createElement('canvas'); c.width = w; c.height = hgt;
  const ctx = c.getContext('2d');
  let size = hgt * 0.62;
  ctx.font = `${size}px ${FONT}`;
  while (size > 20 && ctx.measureText(text).width > w - 30) { size -= 4; ctx.font = `${size}px ${FONT}`; }
  ctx.fillStyle = '#0f1f54'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, hgt / 2);
  return c;
}
function pad(cls, hint) {
  const canvas = h('canvas');
  const wrap = h('div', { className: 'pad ' + cls }, canvas, h('span', { className: 'hint' }, hint));
  let drawing = false, dirty = false, ctx;
  const size = () => { const r = canvas.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1; canvas.width = r.width * dpr; canvas.height = r.height * dpr; ctx = canvas.getContext('2d'); ctx.lineWidth = 2.6 * dpr; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0f1f54'; };
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * (canvas.width / r.width), (e.clientY - r.top) * (canvas.height / r.height)]; };
  canvas.addEventListener('pointerdown', (e) => { if (!ctx) size(); drawing = true; canvas.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y + 0.1); ctx.stroke(); dirty = true; });
  canvas.addEventListener('pointermove', (e) => { if (!drawing) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); });
  const end = () => { drawing = false; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  const clear = h('button', { className: 'btn clear', type: 'button' }, 'Clear');
  clear.addEventListener('click', () => { if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height); dirty = false; });
  wrap.append(clear);
  return { el: wrap, init: size, value: () => (dirty ? trim(canvas) : null) };
}

function adopt() {
  const needSig = info.fields.some((f) => f.type === 'signature');
  const needInit = info.fields.some((f) => f.type === 'initials');
  const parts = info.signer.name.trim().split(/\s+/);
  const nameIn = h('input', { className: 'input', id: 'adopt-name', value: info.signer.name, maxlength: '80' });
  const initIn = h('input', { className: 'input', id: 'adopt-init', value: parts.map((p) => p[0] || '').join('').toUpperCase().slice(0, 4), maxlength: '5' });
  const preview = h('div', { className: 'preview' });
  const drawSig = pad('', 'Draw your signature'), drawInit = pad('small', 'Draw your initials');
  let mode = 'type';
  const typeBox = h('div', {}, h('div', { className: 'row' }, needSig ? h('label', {}, h('span', {}, 'Full name'), nameIn) : null, needInit ? h('label', { style: { maxWidth: '130px' } }, h('span', {}, 'Initials'), initIn) : null), preview);
  const drawBox = h('div', { style: { display: 'none' } }, needSig ? h('div', { className: 'padlab' }, h('span', {}, 'Signature'), drawSig.el) : null, needInit ? h('div', { className: 'padlab', style: { marginTop: '10px' } }, h('span', {}, 'Initials'), drawInit.el) : null);
  const repaint = () => preview.replaceChildren(...[needSig && nameIn.value.trim() && typed(nameIn.value.trim(), 900, 200), needInit && initIn.value.trim() && typed(initIn.value.trim(), 360, 200)].filter(Boolean));
  nameIn.addEventListener('input', repaint); initIn.addEventListener('input', repaint);
  document.fonts?.load('60px "Dancing Script"').then(repaint, repaint);
  repaint();
  const tType = h('button', { className: 'on', type: 'button' }, 'Type'), tDraw = h('button', { type: 'button' }, 'Draw');
  tType.addEventListener('click', () => { mode = 'type'; tType.className = 'on'; tDraw.className = ''; typeBox.style.display = ''; drawBox.style.display = 'none'; });
  tDraw.addEventListener('click', () => { mode = 'draw'; tDraw.className = 'on'; tType.className = ''; typeBox.style.display = 'none'; drawBox.style.display = ''; requestAnimationFrame(() => { drawSig.init(); drawInit.init(); }); });
  const err = h('div');
  return new Promise((resolve) => {
    const close = (v) => { scrim.remove(); resolve(v); };
    const ok = h('button', { className: 'btn primary', id: 'adopt-go' }, 'Adopt and sign');
    ok.addEventListener('click', () => {
      let sig = null, init = null;
      if (mode === 'type') { if (needSig) sig = trim(typed(nameIn.value.trim(), 900, 200)); if (needInit) init = trim(typed(initIn.value.trim(), 360, 200)); }
      else { if (needSig) sig = drawSig.value(); if (needInit) init = drawInit.value(); }
      if ((needSig && !sig) || (needInit && !init)) { err.replaceChildren(h('div', { className: 'err' }, needSig && !sig ? 'Add your signature.' : 'Add your initials.')); return; }
      state.sig = sig; state.init = init; close(true);
    });
    const scrim = h('div', { className: 'scrim' }, h('div', { className: 'modal', role: 'dialog', 'aria-label': 'Adopt your signature' },
      h('h2', {}, 'Adopt your signature'), h('div', { className: 'tabs' }, tType, tDraw), typeBox, drawBox, err,
      h('p', { className: 'legal' }, `By clicking Adopt and sign, I agree that this signature and these initials are the electronic representation of my signature and initials for all purposes when I use them on documents, just the same as a pen-and-paper signature.`),
      h('div', { className: 'foot' }, h('button', { className: 'btn ghost', onclick: () => close(false) }, 'Cancel'), ok)));
    document.body.append(scrim);
  });
}

start();
