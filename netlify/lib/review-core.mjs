// Outside broker review: an agent sends chosen documents to a broker or compliance team who
// isn't on Groundwork (an eXp agent's broker, say). They get an emailed link to a review page,
// approve or send back each document, and the results land on the transaction like an
// in-house review. The link is signed with the company's secret, covers only the documents
// sent, and stops working when it expires or is cancelled.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { emailHtml, emailText } from './mail.mjs';
import { pageShell, escHtml as esc, ACCENTS, messagePageHtml } from '../../src/capture.js';

const DAYS = 30;
const nowIso = () => new Date().toISOString();
const rid = (p) => p + randomBytes(6).toString('hex');
const str = (v, n = 500) => String(v ?? '').trim().slice(0, n);
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const mac = (secret, r) => createHmac('sha256', 'review|' + secret).update(`${r.id}|${r.nonce}`).digest('base64url').slice(0, 32);
export const reviewToken = (secret, r) => `${r.id}.${mac(secret, r)}`;
export const reviewUrl = (base, secret, r) => `${base}/r/${reviewToken(secret, r)}`;
// What the app sees (no nonce).
export const publicReq = ({ nonce, ...r }) => r;
const both = (c) => ({ html: emailHtml(c), text: emailText(c) });

async function sendInvite(mail, r, url, tx, company) {
  if (!mail) return false;
  const n = r.docIds.length;
  return !!(await mail.send({
    to: r.reviewer.email, replyTo: r.createdBy.email,
    subject: `Review request: ${tx.name} (${n} document${n === 1 ? '' : 's'})`,
    ...both({ heading: `${r.createdBy.name || r.createdBy.email} sent documents for your review`, lines: [`${tx.name} — ${n} document${n === 1 ? '' : 's'}`, ...(r.message ? [r.message] : []), 'Open the link to view each document and approve it or send it back with a note. No account needed.'], button: 'Review documents', url, footer: `${company} · This link works for ${DAYS} days.` }),
  }).catch(() => false));
}

/* ---------- agent side (signed in, from /api/docs/*) ---------- */
export async function reviewRoutes(route, data, ctx) {
  const { me, db, find, access, json, mail, secret, base, company, rows } = ctx;
  const by = { email: me.email, name: me.name };
  if (route === 'send-review') {
    const tx = find('transactions', str(data.txId, 40));
    if (!tx || !access.allowedTx(tx.id)) return json({ error: 'Transaction not found.' }, 404);
    const name = str(data.name, 100), email = str(data.email, 200).toLowerCase();
    if (!name) return json({ error: 'Add the broker’s name.' }, 400);
    if (!EMAIL.test(email)) return json({ error: 'Add the broker’s email.' }, 400);
    const docIds = [...new Set((Array.isArray(data.docIds) ? data.docIds : []).map(String))].filter((id) => { const d = find('docs', id); return d && d.txId === tx.id && d.versions?.length; });
    if (!docIds.length) return json({ error: 'Pick at least one uploaded document.' }, 400);
    if (!mail) return json({ error: 'Email isn’t set up, so the link can’t be sent.' }, 503);
    const r = { id: rid('rr'), nonce: randomBytes(12).toString('base64url'), txId: tx.id, docIds, reviewer: { name, email }, message: str(data.message, 2000), createdBy: by, createdAt: nowIso(), expiresAt: new Date(Date.now() + DAYS * 864e5).toISOString(), status: 'open', events: [{ at: nowIso(), text: `Sent to ${name} (${email}) by ${by.name || by.email}` }] };
    const ok = await sendInvite(mail, r, reviewUrl(base, secret, r), tx, company);
    if (!ok) return json({ error: 'The email didn’t send. Check the address and try again.' }, 502);
    await db.upsert([{ kind: 'reviewreqs', id: r.id, data: r }], me.email);
    return json({ req: publicReq(r) }, 201);
  }
  const r = find('reviewreqs', str(data.id, 40));
  if (!r || !access.allowedTx(r.txId)) return json({ error: 'Review request not found.' }, 404);
  const tx = find('transactions', r.txId);
  if (route === 'review-resend') {
    if (r.status === 'cancelled') return json({ error: 'This request was cancelled. Send a new one.' }, 400);
    // A fresh link: the old one stops working, and the clock restarts.
    const next = { ...r, nonce: randomBytes(12).toString('base64url'), expiresAt: new Date(Date.now() + DAYS * 864e5).toISOString(), status: r.status === 'done' ? 'done' : 'open', events: [...r.events, { at: nowIso(), text: `Link re-sent by ${by.name || by.email}` }] };
    if (!(await sendInvite(mail, next, reviewUrl(base, secret, next), tx, company))) return json({ error: 'The email didn’t send. Try again.' }, 502);
    await db.upsert([{ kind: 'reviewreqs', id: r.id, data: next }], me.email);
    return json({ req: publicReq(next) });
  }
  if (route === 'review-cancel') {
    if (r.status === 'cancelled') return json({ req: publicReq(r) });
    const next = { ...r, status: 'cancelled', events: [...r.events, { at: nowIso(), text: `Cancelled by ${by.name || by.email}; the link no longer works` }] };
    await db.upsert([{ kind: 'reviewreqs', id: r.id, data: next }], me.email);
    return json({ req: publicReq(next) });
  }
  return null;
}

/* ---------- reviewer side (public link /r/<token>) ---------- */
export async function handleReviewLink(req, sub, ctx) {
  const { db, storage, mail, secret, base, company, now = Date.now } = ctx;
  const [token, action] = sub;
  const [id, m] = String(token || '').split('.');
  const bad = (t, x, s = 404) => new Response(messagePageHtml(t, x), { status: s, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (!/^rr[0-9a-f]{12}$/.test(id || '') || !m) return bad('Link not valid', 'Check the link in your email.');
  const row = await db.get('reviewreqs', id);
  const r = row?.data;
  const good = r && (() => { const a = Buffer.from(m), b = Buffer.from(mac(secret, r)); return a.length === b.length && timingSafeEqual(a, b); })();
  if (!good) return bad('Link not valid', 'This review link isn’t valid. If it was re-sent, use the newest email.');
  if (r.status === 'cancelled') return bad('Review cancelled', `${r.createdBy.name || 'The agent'} cancelled this review request.`, 410);
  if (Date.parse(r.expiresAt) < now()) return bad('Link expired', `This link expired. Ask ${r.createdBy.name || 'the agent'} to send it again.`, 410);
  const tx = (await db.get('transactions', r.txId))?.data;
  if (!tx) return bad('File not found', 'This transaction file is no longer available.');
  const docs = (await Promise.all(r.docIds.map((d) => db.get('docs', d)))).map((x) => x?.data).filter((d) => d && d.txId === tx.id);
  const reviewer = { name: r.reviewer.name, email: r.reviewer.email, outside: true };

  if (action === 'file' && req.method === 'GET') {
    const doc = docs.find((d) => d.id === new URL(req.url).searchParams.get('docId'));
    const v = doc?.versions.at(-1);
    if (!v || !storage) return bad('Not found', 'That document isn’t in this review.');
    return new Response(null, { status: 302, headers: { Location: await storage.downloadUrl(v.path, null), 'Cache-Control': 'no-store' } });
  }

  if (action === 'decide' && req.method === 'POST') {
    const data = await req.json().catch(() => ({}));
    const doc = docs.find((d) => d.id === data.docId);
    if (!doc) return json({ error: 'That document isn’t in this review.' }, 404);
    const decision = data.decision === 'approved' ? 'approved' : data.decision === 'rejected' ? 'rejected' : null;
    if (!decision) return json({ error: 'Choose approve or needs changes.' }, 400);
    const note = str(data.note, 2000);
    if (decision === 'rejected' && !note) return json({ error: 'Say what needs to change so the agent can fix it.' }, 400);
    const at = new Date(now()).toISOString();
    const v = doc.versions.length - 1;
    const next = { ...doc, status: decision, review: { decision, note, at, by: reviewer }, history: [...doc.history, { at, by: reviewer, action: decision, note: (note ? note + ' ' : '') + '(outside review)' }] };
    const writes = [{ kind: 'docs', id: doc.id, data: next }];
    if (decision === 'rejected') { const t = rid('t'); writes.push({ kind: 'tasks', id: t, data: { id: t, title: `Fix document: ${doc.name}`, type: 'Paperwork', due: at, contactId: tx.contactId || null, done: false, agentId: tx.agentId || null, body: `${r.reviewer.name}: ${note}`, txId: tx.id } }); }
    const fresh = (await db.get('reviewreqs', r.id))?.data || r;
    writes.push({ kind: 'reviewreqs', id: r.id, data: { ...fresh, openedAt: fresh.openedAt || at, decisions: { ...(fresh.decisions || {}), [doc.id]: { decision, note, at, v } }, events: [...fresh.events, { at, text: `${doc.name}: ${decision === 'approved' ? 'approved' : 'needs changes'} by ${r.reviewer.name}` }] } });
    await db.upsert(writes, 'review:' + r.reviewer.email);
    return json({ ok: true, status: decision });
  }

  if (action === 'done' && req.method === 'POST') {
    const fresh = (await db.get('reviewreqs', r.id))?.data || r;
    const dec = fresh.decisions || {};
    const approved = docs.filter((d) => dec[d.id]?.decision === 'approved' && dec[d.id].v === d.versions.length - 1);
    const fix = docs.filter((d) => dec[d.id]?.decision === 'rejected' && dec[d.id].v === d.versions.length - 1);
    const open = docs.length - approved.length - fix.length;
    const at = new Date(now()).toISOString();
    await db.upsert([{ kind: 'reviewreqs', id: r.id, data: { ...fresh, status: 'done', doneAt: at, events: [...fresh.events, { at, text: `${r.reviewer.name} finished the review: ${approved.length} approved, ${fix.length} need changes${open ? `, ${open} not reviewed` : ''}` }] } }], 'review:' + r.reviewer.email);
    if (mail) await mail.send({ to: r.createdBy.email, replyTo: r.reviewer.email, subject: `Review finished: ${tx.name}`, ...both({ heading: `${r.reviewer.name} finished reviewing ${tx.name}`, lines: [`${approved.length} approved · ${fix.length} need changes${open ? ` · ${open} not reviewed` : ''}`, ...fix.map((d) => `Needs changes — ${d.name}: ${dec[d.id].note}`)], button: 'Open the transaction', url: `${base}/#tx-${tx.id}`, footer: 'Sent by Groundwork.' }) }).catch(() => {});
    return json({ ok: true });
  }

  if (req.method !== 'GET' || action) return json({ error: 'Not found.' }, 404);
  if (!r.openedAt) await db.upsert([{ kind: 'reviewreqs', id: r.id, data: { ...r, openedAt: new Date(now()).toISOString(), events: [...r.events, { at: new Date(now()).toISOString(), text: `Opened by ${r.reviewer.name}` }] } }], 'review:' + r.reviewer.email);
  return new Response(reviewPage(r, tx, docs, company, `${base}/r/${token}`), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

function reviewPage(r, tx, docs, company, api) {
  const dec = r.decisions || {};
  const fmt = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Phoenix' });
  const row = (d) => {
    const v = d.versions.at(-1);
    const cur = dec[d.id] && dec[d.id].v === d.versions.length - 1 ? dec[d.id] : null;
    return `<div class="doc" data-id="${esc(d.id)}" data-state="${cur ? cur.decision : 'open'}">
      <div class="dh"><div style="min-width:0"><b>${esc(d.name)}</b><span class="meta">${esc(v.fileName)} · uploaded ${esc(fmt(v.at))}${d.versions.length > 1 ? ` · version ${d.versions.length}` : ''}</span></div><a class="open" href="${esc(api)}/file?docId=${esc(d.id)}" target="_blank" rel="noopener">Open</a></div>
      <div class="state">${cur ? (cur.decision === 'approved' ? '<span class="ok">✓ Approved</span>' : `<span class="no">Needs changes</span> <span class="meta">${esc(cur.note)}</span>`) : ''}</div>
      <div class="acts"><button class="btn ok-b" data-act="approved">Approve</button><button class="btn no-b" data-act="rejected">Needs changes</button></div>
      <div class="why" hidden><textarea placeholder="What needs to change?"></textarea><div class="acts"><button class="btn no-b" data-act="send">Send back</button><button class="btn ghost" data-act="cancel">Cancel</button></div></div>
    </div>`;
  };
  const body = `<main class="wrap" style="max-width:720px"><div class="card">
    <p class="meta" style="margin:0 0 6px">${esc(company)} · review request from ${esc(r.createdBy.name || r.createdBy.email)}</p>
    <h1>${esc(tx.name)}</h1>
    ${r.message ? `<p class="intro">${esc(r.message)}</p>` : '<p class="intro">Open each document, then approve it or send it back with a note. Your decisions save as you go.</p>'}
    <div id="docs">${docs.map(row).join('')}</div>
    <div class="err" id="err" role="alert" hidden></div>
    <button class="btn" id="done" style="width:100%;margin-top:18px">Finish review and notify ${esc((r.createdBy.name || 'the agent').split(' ')[0])}</button>
    <p class="meta" id="donemsg" hidden style="text-align:center;margin-top:12px"></p>
  </div><p class="fine">Reviewing as ${esc(r.reviewer.name)} (${esc(r.reviewer.email)}) · Powered by Groundwork</p></main>
  <style>.meta{color:var(--muted);font-size:13.5px;display:block}.doc{border:1px solid var(--rule);border-radius:12px;padding:14px;margin:0 0 10px}.doc[data-state=approved]{border-color:#9fd3b5;background:#f3fbf6}.doc[data-state=rejected]{border-color:#f0b8b2;background:#fdf5f4}
  .dh{display:flex;gap:12px;align-items:flex-start;justify-content:space-between}.dh b{display:block}.open{flex:none;font-weight:600;color:var(--accent);text-decoration:none;border:1.5px solid var(--accent);border-radius:10px;padding:8px 14px}
  .acts{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.acts .btn{min-height:40px;padding:8px 16px;font-size:15px}.ok-b{background:#1e8a5a}.no-b{background:#fff;color:#a3271f;border:1.5px solid #e4a59f}.btn.ghost{background:none;color:var(--muted)}
  .doc[data-state=approved] .ok-b,.doc[data-state=rejected] .no-b{display:none}.state{margin-top:6px}.ok{color:#1e8a5a;font-weight:700}.no{color:#a3271f;font-weight:700}.why textarea{margin-top:10px}</style>`;
  const script = `(function(){var API=${JSON.stringify(api)},err=document.getElementById('err');
function post(p,b){return fetch(API+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b||{})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'That didn’t save. Try again.');return j;});});}
function set(el,state,note){el.dataset.state=state;var s=el.querySelector('.state');s.innerHTML='';var x=document.createElement('span');x.className=state==='approved'?'ok':'no';x.textContent=state==='approved'?'✓ Approved':'Needs changes';s.appendChild(x);if(note){var n=document.createElement('span');n.className='meta';n.textContent=note;s.appendChild(n);}el.querySelector('.why').hidden=true;}
[].forEach.call(document.querySelectorAll('.doc'),function(el){el.addEventListener('click',function(e){var b=e.target.closest('[data-act]');if(!b)return;var a=b.dataset.act;err.hidden=true;
if(a==='rejected'){el.querySelector('.why').hidden=false;el.querySelector('textarea').focus();return;}
if(a==='cancel'){el.querySelector('.why').hidden=true;return;}
var note=a==='send'?el.querySelector('textarea').value.trim():'';if(a==='send'&&!note){err.textContent='Say what needs to change.';err.hidden=false;return;}
b.disabled=true;post('/decide',{docId:el.dataset.id,decision:a==='send'?'rejected':'approved',note:note}).then(function(){set(el,a==='send'?'rejected':'approved',note);}).catch(function(x){err.textContent=x.message;err.hidden=false;}).then(function(){b.disabled=false;});});});
document.getElementById('done').addEventListener('click',function(){var b=this;var open=document.querySelectorAll('.doc[data-state=open]').length;if(open&&!confirm(open+' document'+(open>1?'s haven’t':' hasn’t')+' been reviewed. Finish anyway?'))return;b.disabled=true;
post('/done').then(function(){b.hidden=true;var m=document.getElementById('donemsg');m.hidden=false;m.textContent='Done — we let them know. You can still change a decision from this link until it expires.';}).catch(function(x){err.textContent=x.message;err.hidden=false;b.disabled=false;});});})();`;
  return pageShell(`Review: ${tx.name}`, ACCENTS.blue, body, script);
}
