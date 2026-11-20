// Sending email and texts from Groundwork, and receiving texts back.
//  - /api/comm/*      (signed-in): status, connect a mailbox, send email (now or later), blasts, send text
//  - /api/twilio/*    (Twilio only, signature checked): incoming texts, delivery status
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { PROVIDERS, providerReady, getMailbox, putMailbox, publicMailbox, mailboxKey, authUrl, readState, finishOAuth, deliver, runOutbox, ATTACH_EACH, ATTACH_TOTAL, rid, compose, sendAs } from './mail-core.mjs';
import { ESCROW, ESCROW_MAX_BYTES } from '../../src/txdata.js';
import { safeName } from './storage.mjs';
import { makeAccess } from './access.mjs';
import { reducer, act } from '../../src/store.js';
import { fromRecords, diff } from '../../src/records.js';
import { uid, iso } from '../../src/lib.js';
import { phoneKey, twiml as twimlOut, say, dial, record, hangup, sayable } from './phone.mjs';
import { validOrg, MAIN } from './tenant.mjs';

const str = (v, max) => String(v ?? '').trim().slice(0, max);
const digits = (v) => String(v || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
const e164 = (v) => { const d = digits(v); return d.length === 10 ? '+1' + d : d.length > 10 ? '+' + d : null; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const STOP_WORDS = ['stop', 'stopall', 'unsubscribe', 'cancel', 'end', 'quit', 'revoke', 'optout'];
export const START_WORDS = ['start', 'unstop', 'yes'];

/* ---------- Twilio client ---------- */
export function makeSms({ sid, token, service, from, fetchImpl = fetch }) {
  if (!sid || !token || !(service || from)) return null;
  return {
    number: from || null,
    async send({ to, body, callback }) {
      const form = new URLSearchParams({ To: to, Body: body, ...(service ? { MessagingServiceSid: service } : { From: from }), ...(callback ? { StatusCallback: callback } : {}) });
      const r = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + token).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: form });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        const known = { 21610: 'This number has replied STOP, so texts to it are blocked.', 21211: 'That phone number isn’t valid.', 21614: 'That number can’t receive texts (it may be a landline).', 30007: 'The carrier blocked the message.' };
        throw Object.assign(new Error(known[d.code] || d.message || 'The text didn’t send.'), { status: 400, code: d.code });
      }
      return { sid: d.sid, status: d.status };
    },
  };
}

// Twilio signs every webhook: base64(HMAC-SHA1(authToken, url + sorted key/value pairs)).
export function twilioSignature(token, url, params) {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('');
  return createHmac('sha1', token).update(Buffer.from(data, 'utf-8')).digest('base64');
}
function validSignature(token, url, params, given) {
  if (!given) return false;
  const a = Buffer.from(twilioSignature(token, url, params)), b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

/* ---------- signed-in: send ---------- */
export const mailDir = (email) => 'mail/' + createHash('sha256').update(String(email).toLowerCase()).digest('hex').slice(0, 16) + '/';
const BAD_EXT = /\.(exe|bat|cmd|com|scr|js|vbs|msi|jar|ps1|sh)$/i;

export async function handleComm(req, ctx) {
  const { me, db, mail, json, readBody, authUsers = {}, mailDomains = [], origin, env = {}, kv, secret, storage, tw, rawStore, org, site, company } = ctx;
  // Texts go out from the user's own business number when they have one.
  const sms = tw && (me.bizNumber || tw.service || tw.shared) ? { number: me.bizNumber || tw.shared || null, send: (m) => tw.sendText({ ...m, from: me.bizNumber || null }) } : ctx.sms || null;
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/comm\/?/, '').replace(/\/$/, '');
  const ownAddress = mailDomains.includes((me.email.split('@')[1] || '').toLowerCase());
  const mb = kv ? await getMailbox(kv, secret, me.email) : null;

  if (route === 'status' && req.method === 'GET') {
    const providers = Object.keys(PROVIDERS).filter((p) => providerReady(env, p));
    const canEmail = !!mb || !!mail;
    return json({
      email: canEmail, emailFrom: mb ? `${me.name} <${mb.address}>` : mail ? (ownAddress ? `${me.name} <${me.email}>` : `${me.name} via Groundwork`) : null,
      mailbox: publicMailbox(mb), providers, text: !!sms, textNumber: sms?.number || null,
      voice: !!tw, phone: { number: me.bizNumber || null, cell: me.cell || null },
    });
  }
  // Connecting a mailbox: send the browser to Microsoft / Google, then back here.
  if (req.method === 'GET' && route.startsWith('connect/')) {
    const p = route.split('/')[1];
    if (!providerReady(env, p)) return json({ error: 'That mailbox type isn’t set up yet.' }, 400);
    return new Response(null, { status: 302, headers: { Location: authUrl({ env, origin, secret, email: me.email, provider: p }), 'Cache-Control': 'no-store' } });
  }
  if (req.method === 'GET' && route.startsWith('callback/')) {
    const p = route.split('/')[1];
    const back = (q) => new Response(null, { status: 302, headers: { Location: `${new URL(origin).origin}/#email-${q}`, 'Cache-Control': 'no-store' } });
    const st = readState(secret, url.searchParams.get('state'));
    if (!st || st.p !== p || st.e !== me.email.toLowerCase()) return back('error');
    if (url.searchParams.get('error') || !url.searchParams.get('code')) return back('cancelled');
    try {
      const box = await finishOAuth({ env, origin, provider: p, code: url.searchParams.get('code'), owner: me.email, fetchImpl: ctx.fetchImpl || fetch });
      await putMailbox(kv, secret, box);
      return back('connected');
    } catch (e) { console.error('oauth failed', e.message); return back('error'); }
  }
  if (req.method === 'GET' && route === 'phone/search') {
    if (!tw) return json({ error: 'Phone numbers aren’t set up yet.' }, 503);
    const area = String(url.searchParams.get('area') || '').replace(/\D/g, '');
    if (!/^[2-9]\d{2}$/.test(area)) return json({ error: 'Enter a 3-digit area code, like 602.' }, 400);
    const list = await tw.searchNumbers(area);
    return json({ numbers: list });
  }
  if (req.method === 'GET' && route.startsWith('recording/')) {
    if (!tw) return json({ error: 'Not found.' }, 404);
    const row = await db.get('activities', route.split('/')[1]);
    const a = row?.data;
    if (!a?.recording) return json({ error: 'Not found.' }, 404);
    const access = makeAccess(me, await db.all(), authUsers);
    if (!access.allowedContact(a.contactId)) return json({ error: 'Not found.' }, 404);
    const r = await tw.recording(a.recording);
    if (!r) return json({ error: 'That recording isn’t available.' }, 404);
    return new Response(r.body, { status: 200, headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, max-age=3600' } });
  }
  if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
  const { data } = await readBody(req);

  /* ---- the user's business number ---- */
  const saveUser = async (patch) => {
    const users = (await rawStore.get('users', { type: 'json', consistency: 'strong' })) || {};
    const u = users[me.email]; if (!u) throw Object.assign(new Error('Login not found.'), { status: 404 });
    for (const [k, v] of Object.entries(patch)) { if (v === null) delete u[k]; else u[k] = v; }
    await rawStore.setJSON('users', users);
    Object.assign(me, patch);
  };
  if (route === 'phone/buy') {
    if (!tw) return json({ error: 'Phone numbers aren’t set up yet.' }, 503);
    if (me.bizNumber) return json({ error: 'You already have a business number. Release it first to pick a different one.' }, 400);
    const want = String(data.number || '');
    if (!/^\+1[2-9]\d{9}$/.test(want)) return json({ error: 'Pick one of the numbers shown.' }, 400);
    const got = await tw.buyNumber(want, { site, label: `Groundwork · ${company || org} · ${me.email}` });
    await rawStore.setJSON(phoneKey(got.number), { org, email: me.email, sid: got.sid, number: got.number, at: iso(Date.now()) });
    await saveUser({ bizNumber: got.number, bizSid: got.sid });
    return json({ phone: { number: got.number, cell: me.cell || null } });
  }
  if (route === 'phone/release') {
    if (!tw || !me.bizNumber) return json({ error: 'You don’t have a business number.' }, 400);
    await tw.releaseNumber(me.bizSid);
    await rawStore.delete(phoneKey(me.bizNumber));
    await saveUser({ bizNumber: null, bizSid: null });
    return json({ phone: { number: null, cell: me.cell || null } });
  }
  if (route === 'phone/cell') {
    const cell = e164(data.cell);
    if (data.cell && (!cell || !/^\+1[2-9]\d{9}$/.test(cell))) return json({ error: 'Enter a 10-digit US cell number.' }, 400);
    if (cell && me.bizNumber && cell === me.bizNumber) return json({ error: 'Use your own cell, not your business number.' }, 400);
    await saveUser({ cell: cell || null });
    return json({ phone: { number: me.bizNumber || null, cell: cell || null } });
  }

  if (route === 'disconnect') { if (kv) await kv.delete(mailboxKey(me.email)); return json({ ok: true }); }

  // Attachments go to the sender's own folder first.
  if (route === 'attach') {
    if (!storage) return json({ error: 'File storage isn’t connected.' }, 503);
    const name = str(data.fileName, 180);
    if (!name || BAD_EXT.test(name)) return json({ error: 'That kind of file can’t be attached.' }, 400);
    if (!(Number(data.size) > 0 && Number(data.size) <= ATTACH_EACH)) return json({ error: 'Attachments can be up to 3 MB each. For bigger files, share a link.' }, 400);
    const path = mailDir(me.email) + rid('f') + '-' + safeName(name);
    return json({ path, uploadUrl: await storage.uploadUrl(path) });
  }

  const rows = await db.all();
  const access = makeAccess(me, rows, authUsers);
  const settings = rows.find((r) => r.kind === 'settings' && r.id === 'mail')?.data || {};

  // Open escrow: email title/escrow and the lender from the agent's own mailbox, with the
  // transaction's documents attached. Recipients must be on the file (parties or the client).
  if (route === 'escrow') {
    if (!mb && !mail) return json({ error: 'Connect your mailbox in Email & phone settings first.' }, 400);
    const tx = rows.find((r) => r.kind === 'transactions' && r.id === data.txId)?.data;
    if (!tx || !access.allowedTx(tx.id)) return json({ error: 'Transaction not found.' }, 404);
    if (!ESCROW[tx.type]) return json({ error: 'Escrow isn’t opened for this kind of transaction.' }, 400);
    const client = tx.contactId ? rows.find((r) => r.kind === 'contacts' && r.id === tx.contactId)?.data : null;
    const onFile = new Set([...(tx.parties || []).map((p) => p.email), ...((client?.emails || []).map((e) => e.v)), me.email].map((e) => String(e || '').trim().toLowerCase()).filter(Boolean));
    const list = (v) => [...new Set((Array.isArray(v) ? v : []).map((e) => String(e || '').trim().toLowerCase()).filter(Boolean))];
    const to = list(data.to), cc = list(data.cc).filter((e) => !to.includes(e));
    if (!to.length) return json({ error: 'Pick who it goes to.' }, 400);
    if (to.length + cc.length > 12) return json({ error: 'That’s too many recipients.' }, 400);
    const stray = [...to, ...cc].find((e) => !onFile.has(e));
    if (stray) return json({ error: `${stray} isn’t on this transaction. Add them under Parties first.` }, 400);
    const subject = str(data.subject, 200), body = str(data.body, 20000);
    if (!subject) return json({ error: 'Add a subject.' }, 400);
    if (!body) return json({ error: 'Write a message.' }, 400);
    const ids = [...new Set((Array.isArray(data.docIds) ? data.docIds : []).map(String))].slice(0, 20);
    const files = [];
    for (const id of ids) {
      const doc = rows.find((r) => r.kind === 'docs' && r.id === id)?.data;
      const v = doc?.txId === tx.id ? doc.versions?.at(-1) : null;
      if (!v) return json({ error: 'One of those documents isn’t on this transaction anymore. Reopen the email and try again.' }, 400);
      files.push({ name: v.fileName, type: v.type, size: v.size || 0, path: v.path, doc: doc.name });
    }
    if (!files.length) return json({ error: 'Attach at least one document.' }, 400);
    if (files.reduce((n, f) => n + f.size, 0) > ESCROW_MAX_BYTES) return json({ error: 'Those files add up to more than 15 MB, which many title companies’ email won’t accept. Leave one out and send it separately.' }, 400);
    if (!storage) return json({ error: 'File storage isn’t connected.' }, 503);
    const attachments = [];
    for (const f of files) attachments.push({ name: f.name, type: f.type, bytes: await storage.get(f.path) });
    const before = fromRecords(rows);
    const meUser = before.users.find((u) => String(u.email).toLowerCase() === me.email.toLowerCase()) || {};
    const trackId = rid('m', 8);
    const { text, html } = compose({ body, signature: meUser.signature || '', track: false, clicks: false, origin, secret, trackId, footerAddress: '' });
    const sent = await sendAs({ ...ctx, mailDomains }, { email: me.email, name: me.name }, { to, cc, subject, text, html, bcc: data.copyMe ? me.email : undefined, attachments, gwId: trackId });
    const at = iso(Date.now());
    const escrow = { at, by: { email: me.email, name: me.name }, to, cc, docs: files.map((f) => f.doc), via: sent.via };
    let s = { ...before, me: access.myId || before.users[0]?.id, sample: false };
    s = reducer(s, { type: 'tx/save', tx: { ...tx, escrow, escrowLog: [...(tx.escrowLog || []), escrow].slice(-10) }, log: `${tx.escrow ? 'Re-sent' : 'Sent'} open-escrow email to ${[...to, ...cc].join(', ')} with ${files.map((f) => f.doc).join(', ')}`, by: me.name || me.email });
    const activity = client ? act(client.id, 'email', body, { dir: 'out', subject, escrow: true, by: access.myId || null, to: [...to, ...cc].join(', '), sent: true, via: sent.via, attachments: files.map((f) => ({ name: f.name, size: f.size })), txId: tx.id }) : null;
    if (activity) s = reducer(s, { type: 'activity/add', activity });
    const d = diff(before, s);
    if (d.upserts.length) await db.upsert(d.upserts, me.email);
    return json({ tx: s.transactions.find((t) => t.id === tx.id), activity });
  }

  if (route === 'mail-settings') {
    if (me.role !== 'owner') return json({ error: 'Only the broker can change this.' }, 403);
    const next = { ...settings, footerAddress: str(data.footerAddress, 300) };
    await db.upsert([{ kind: 'settings', id: 'mail', data: next }], me.email);
    return json({ settings: next });
  }

  if (route === 'cancel') {
    const row = await db.get('outbox', String(data.id || ''));
    if (!row) return json({ error: 'Not found.' }, 404);
    if (me.role !== 'owner' && row.data.by.email.toLowerCase() !== me.email.toLowerCase()) return json({ error: 'Only the sender can cancel this.' }, 403);
    if (row.data.status !== 'scheduled') return json({ error: 'It already went out.' }, 400);
    const next = { ...row.data, status: 'canceled', canceledAt: iso(Date.now()) };
    if (!(await db.replaceIf('outbox', row.data.id, next, row.updated_at, me.email))) return json({ error: 'It’s sending right now.' }, 409);
    // Cancelling a blast cancels everything still waiting in it.
    if (data.blast && row.data.blastId) for (const r of rows.filter((x) => x.kind === 'outbox' && x.data.blastId === row.data.blastId && x.data.status === 'scheduled' && x.id !== row.data.id)) { const cur = await db.get('outbox', r.id); if (cur?.data.status === 'scheduled') await db.replaceIf('outbox', r.id, { ...cur.data, status: 'canceled' }, cur.updated_at, me.email); }
    return json({ outbox: next });
  }

  const checkFiles = (list) => {
    const files = (Array.isArray(list) ? list : []).slice(0, 10).map((a) => ({ path: String(a.path || ''), name: str(a.name, 180), size: Number(a.size) || 0, type: str(a.type, 100) || 'application/octet-stream' }));
    if (files.some((f) => !f.path.startsWith(mailDir(me.email)) || f.path.includes('..'))) throw Object.assign(new Error('Attach the file again.'), { status: 400 });
    if (files.reduce((n, f) => n + f.size, 0) > ATTACH_TOTAL) throw Object.assign(new Error('Attachments can add up to 10 MB.'), { status: 400 });
    return files;
  };
  const when = (v) => { const t = v ? new Date(v).getTime() : 0; if (v && !Number.isFinite(t)) throw Object.assign(new Error('Pick a valid time.'), { status: 400 }); return t > Date.now() + 60000 ? new Date(t).toISOString() : null; };

  // One email to many people, personalized, with an unsubscribe link.
  if (route === 'blast') {
    if (!mb && !mail) return json({ error: 'Connect your mailbox in Email settings first.' }, 400);
    const subject = str(data.subject, 200), body = str(data.body, 20000);
    if (!subject || !body) return json({ error: 'Add a subject and a message.' }, 400);
    const ids = [...new Set(Array.isArray(data.contactIds) ? data.contactIds.map(String) : [])].slice(0, 2000);
    const opted = new Set(rows.filter((r) => r.kind === 'emailoptouts').map((r) => r.id));
    const people = ids.map((id) => rows.find((r) => r.kind === 'contacts' && r.id === id)?.data).filter((c) => c && access.allowedContact(c.id) && c.stage !== 'Trash');
    const list = people.map((c) => ({ c, to: (c.emails || []).map((e) => String(e.v).toLowerCase()).find((e) => !opted.has(e)) })).filter((x) => x.to);
    if (!list.length) return json({ error: 'None of these people have an email address you can send to.' }, 400);
    const sendAt = when(data.sendAt) || iso(Date.now());
    const blast = { id: rid('bl'), subject, body, attachments: checkFiles(data.attachments), by: { email: me.email, name: me.name }, createdAt: iso(Date.now()), sendAt, count: list.length, skipped: people.length - list.length, stats: {} };
    const out = list.map(({ c, to }) => ({ kind: 'outbox', id: rid('ob'), data: null, c, to }));
    for (const o of out) o.data = { id: o.id, blastId: blast.id, contactId: o.c.id, to: o.to, by: blast.by, sendAt, status: 'scheduled', createdAt: blast.createdAt };
    await db.upsert([{ kind: 'blasts', id: blast.id, data: blast }, ...out.map((o) => ({ kind: 'outbox', id: o.id, data: o.data }))], me.email);
    let started = null;
    if (sendAt <= iso(Date.now() + 1000)) started = await runOutbox({ ...ctx, mailDomains, fallbackFrom: ctx.fallbackFrom }, { limit: 12 }).catch((e) => { console.error(e); return null; });
    return json({ blast, queued: list.length, skipped: people.length - list.length, started });
  }

  const contact = rows.find((r) => r.kind === 'contacts' && r.id === data.contactId)?.data;
  if (!contact || !access.allowedContact(contact.id)) return json({ error: 'Person not found.' }, 404);
  const by = access.myId;

  if (route === 'email') {
    if (!mb && !mail) return json({ error: 'Connect your mailbox in Email settings first.' }, 400);
    const to = str(data.to, 200).toLowerCase();
    if (!(contact.emails || []).some((e) => String(e.v).toLowerCase() === to)) return json({ error: 'Pick one of this person’s email addresses.' }, 400);
    const subject = str(data.subject, 200), body = str(data.body, 20000);
    if (!subject) return json({ error: 'Add a subject.' }, 400);
    if (!body) return json({ error: 'Write a message.' }, 400);
    const attachments = checkFiles(data.attachments);
    const sendAt = when(data.sendAt);
    if (sendAt) {
      const o = { id: rid('ob'), contactId: contact.id, to, subject, body, attachments, bcc: data.copyMe ? me.email : undefined, by: { email: me.email, name: me.name }, sendAt, status: 'scheduled', createdAt: iso(Date.now()) };
      await db.upsert([{ kind: 'outbox', id: o.id, data: o }], me.email);
      return json({ outbox: o });
    }
    const before = fromRecords(rows);
    let s = { ...before, me: by || before.users[0]?.id, sample: false, mailSettings: settings };
    const activity = await deliver({ ...ctx, mailDomains }, { me: { email: me.email, name: me.name }, contact, to, subject, body, attachments, bcc: data.copyMe ? me.email : undefined, s });
    s = reducer(s, { type: 'activity/add', activity });
    const d = diff(before, s);
    if (d.upserts.length) await db.upsert(d.upserts, me.email);
    return json({ activity });
  }

  if (route === 'call') {
    if (!tw) return json({ error: 'Calling isn’t set up yet.' }, 503);
    if (!me.bizNumber) return json({ error: 'Get a business number first: your name (top right) → Email & phone.', code: 'no-number' }, 400);
    if (!me.cell) return json({ error: 'Add your cell number under your name (top right) → Email & phone, so Groundwork can ring you.', code: 'no-cell' }, 400);
    const d = digits(data.to);
    if (!(contact.phones || []).some((p) => digits(p.v) === d)) return json({ error: 'Pick one of this person’s phone numbers.' }, 400);
    const to = e164(d);
    if (!to) return json({ error: 'That phone number isn’t valid.' }, 400);
    const name = [contact.first, contact.last].filter(Boolean).join(' ');
    const activity = act(contact.id, 'call', 'Calling…', { dir: 'out', by, to: d, status: 'calling', live: true });
    const q = `o=${encodeURIComponent(org)}&a=${activity.id}`;
    const res = await tw.startCall({ agentCell: me.cell, bizNumber: me.bizNumber, url: `${site}/api/twilio/bridge?${q}&to=${encodeURIComponent(to)}&n=${encodeURIComponent(sayable(name))}&biz=${encodeURIComponent(me.bizNumber)}`, statusUrl: `${site}/api/twilio/callstatus?${q}` });
    activity.callSid = res.sid;
    await db.upsert([{ kind: 'activities', id: activity.id, data: activity }], me.email);
    return json({ activity });
  }

  if (route === 'text') {
    if (!sms) return json({ error: 'Texting isn’t set up yet.' }, 503);
    const d = digits(data.to);
    // Opt-outs are kept per phone number, in records only the server writes.
    if (rows.some((r) => r.kind === 'optouts' && r.id === d)) return json({ error: `${contact.first || 'This person'} replied STOP, so Groundwork won’t text that number. They can text START to opt back in.` }, 400);
    if (!(contact.phones || []).some((p) => digits(p.v) === d)) return json({ error: 'Pick one of this person’s phone numbers.' }, 400);
    const to = e164(d);
    if (!to) return json({ error: 'That phone number isn’t valid.' }, 400);
    const body = str(data.body, 1600);
    if (!body) return json({ error: 'Write a message.' }, 400);
    const activity = act(contact.id, 'text', body, { dir: 'out', by, to: d, sent: true, status: 'sending' });
    const res = await sms.send({ to, body, callback: `${origin}/api/twilio/status?a=${activity.id}` });
    activity.sid = res.sid; activity.status = res.status || 'queued';
    await db.upsert([{ kind: 'activities', id: activity.id, data: activity }], me.email);
    return json({ activity });
  }
  return json({ error: 'Not found.' }, 404);
}

/* ---------- Twilio webhooks ---------- */
const twiml = () => new Response('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', { status: 200, headers: { 'Content-Type': 'text/xml' } });

export async function handleTwilio(req, { db: pathDb, dbFor, store, token, site }) {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^(\/o\/[^/]+)?\/api\/twilio\/?/, '');
  if (req.method !== 'POST' || !token) return new Response('Not found', { status: 404 });
  const params = Object.fromEntries(new URLSearchParams(await req.text()));
  // Twilio signs the exact public URL it called; check that (and the forwarded host, behind proxies).
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const urls = [req.url, host ? `https://${host}${url.pathname}${url.search}` : null].filter(Boolean);
  if (!urls.some((u) => validSignature(token, u, params, req.headers.get('x-twilio-signature')))) return new Response('Bad signature', { status: 403 });
  // Which company: by the business number that was called/texted, or the o= we put on our own callback URLs.
  let target = null;
  if ((route === 'sms' || route === 'voice') && store && params.To) target = await store.get(phoneKey(params.To), { type: 'json' });
  const qOrg = url.searchParams.get('o');
  const db = target && dbFor ? dbFor(target.org) : qOrg && validOrg(qOrg) && dbFor ? dbFor(qOrg) : pathDb;
  if (!db) return new Response('Unavailable', { status: 503 });
  const voice = await handleVoice(route, url, params, { db, store, site, target });
  if (voice) return voice;

  if (route === 'status') {
    const id = url.searchParams.get('a');
    const status = str(params.MessageStatus, 20);
    if (!id || !status) return new Response(null, { status: 204 });
    const row = await db.get('activities', id);
    if (row && row.data.sid === params.MessageSid) {
      const err = params.ErrorCode ? { 30003: 'Phone unreachable', 30004: 'Blocked by recipient', 30005: 'Unknown number', 30006: 'Landline or unreachable carrier', 30007: 'Carrier filtered the message', 21610: 'Recipient replied STOP' }[params.ErrorCode] || 'Error ' + params.ErrorCode : null;
      await db.replaceIf('activities', id, { ...row.data, status, ...(err ? { error: err } : {}) }, row.updated_at, 'twilio');
    }
    return new Response(null, { status: 204 });
  }

  if (route === 'sms') {
    const from = digits(params.From);
    const body = str(params.Body, 1600);
    const media = Number(params.NumMedia || 0) > 0 ? ` [${params.NumMedia} attachment${params.NumMedia === '1' ? '' : 's'}]` : '';
    if (!from) return twiml();
    const rows = await db.all();
    const before = fromRecords(rows);
    let s = { ...before, me: before.users[0]?.id || 'u1', sample: false };
    let c = s.contacts.find((x) => (x.phones || []).some((p) => digits(p.v) === from));
    if (!c) {
      // A text from a number we don't know becomes a new lead.
      c = { id: uid('c'), first: '', last: '', stage: 'Lead', source: 'Text message', ...(target ? { agentId: before.users.find((u) => (u.email || '').toLowerCase() === target.email)?.id || null } : {}), phones: [{ v: from, label: 'Mobile' }], emails: [], address: '', lender: '', timeframe: '', priceMin: null, priceMax: null, tags: [], background: '', details: {}, sides: ['res'], created: iso(Date.now()), lastComm: null, runs: [], unread: false };
      s = reducer(s, { type: 'contact/add', contact: c, note: `New lead from a text to your Groundwork number: ${body}`, noteType: 'lead', noteBy: null });
      c = s.contacts.find((x) => x.id === c.id);
    }
    const word = body.toLowerCase().replace(/[^a-z]/g, '');
    s = reducer(s, { type: 'activity/add', activity: act(c.id, 'text', body + media, { dir: 'in', by: null, sid: params.MessageSid, from }) });
    const optedOut = rows.some((r) => r.kind === 'optouts' && r.id === from);
    let optWrite = null, optRemove = null;
    if (STOP_WORDS.includes(word)) {
      optWrite = { kind: 'optouts', id: from, data: { id: from, at: iso(Date.now()), contactId: c.id } };
      s = reducer(s, { type: 'activity/add', activity: act(c.id, 'note', 'Replied STOP — texting to this number is off until they text START.', { by: null }) });
    } else if (START_WORDS.includes(word) && optedOut) {
      optRemove = { kind: 'optouts', id: from };
      s = reducer(s, { type: 'activity/add', activity: act(c.id, 'note', 'Texted START — texting is back on.', { by: null }) });
    }
    const out = diff(before, s);
    if (out.upserts.length) await db.upsert(out.upserts, 'twilio');
    if (optWrite) await db.upsert([optWrite], 'twilio');
    if (optRemove) await db.remove([optRemove]);
    return twiml();
  }
  return new Response('Not found', { status: 404 });
}

/* ---------- calls ---------- */
const fmtDur = (sec) => { const n = Number(sec) || 0; return n >= 60 ? `${Math.floor(n / 60)}m ${n % 60}s` : `${n}s`; };
async function saveActivity(db, a) { await db.upsert([{ kind: 'activities', id: a.id, data: a }], 'twilio'); }
async function markUnread(db, contactId) {
  const row = await db.get('contacts', contactId);
  if (row) await db.upsert([{ kind: 'contacts', id: contactId, data: { ...row.data, unread: true, lastComm: iso(Date.now()) } }], 'twilio');
}

// Returns a TwiML Response for call routes, or null if the route isn't about calls.
async function handleVoice(route, url, params, { db, store, site, target }) {
  const q = (k) => url.searchParams.get(k) || '';
  const org = q('o') || target?.org || MAIN;
  const loadAct = async () => (q('a') ? (await db.get('activities', q('a')))?.data : null);

  // Someone called a business number: ring the agent's cell, or take a message.
  if (route === 'voice') {
    if (!target) return twimlOut(say('Sorry, this number isn’t in service.') + hangup());
    const users = (await store.get('users', { type: 'json' })) || {};
    const agent = users[target.email] || {};
    const from = digits(params.From);
    const rows = await db.all();
    const before = fromRecords(rows);
    let s = { ...before, me: before.users[0]?.id || 'u1', sample: false };
    let c = from ? s.contacts.find((x) => (x.phones || []).some((p) => digits(p.v) === from)) : null;
    if (!c && from) {
      c = { id: uid('c'), first: '', last: '', stage: 'Lead', source: 'Phone call', agentId: before.users.find((u) => (u.email || '').toLowerCase() === target.email)?.id || null, phones: [{ v: from, label: 'Mobile' }], emails: [], address: '', lender: '', timeframe: '', priceMin: null, priceMax: null, tags: [], background: '', details: {}, sides: ['res'], created: iso(Date.now()), lastComm: null, runs: [], unread: false };
      s = reducer(s, { type: 'contact/add', contact: c, note: 'New lead from a call to your Groundwork number.', noteType: 'lead', noteBy: null });
      c = s.contacts.find((x) => x.id === c.id);
    }
    if (!c) return twimlOut(say('Sorry, we couldn’t take your call.') + hangup());
    const a = act(c.id, 'call', 'Incoming call', { dir: 'in', by: null, from, status: 'ringing', callSid: params.CallSid, live: true });
    s = reducer(s, { type: 'activity/add', activity: a });
    const out = diff(before, s);
    if (out.upserts.length) await db.upsert(out.upserts, 'twilio');
    const name = sayable([c.first, c.last].filter(Boolean).join(' ')) || 'a new caller';
    const qs = `o=${encodeURIComponent(org)}&a=${a.id}`;
    if (!agent.cell) return twimlOut(say(`Sorry we missed your call. Please leave a message after the tone.`) + record({ action: `${site}/api/twilio/voicemail?${qs}` }));
    return twimlOut(dial({ callerId: params.From, number: agent.cell, action: `${site}/api/twilio/dialdone?${qs}&dir=in`, whisperUrl: `${site}/api/twilio/whisper?n=${encodeURIComponent(name)}` }));
  }

  // Played to the agent before an incoming call connects.
  if (route === 'whisper') return twimlOut(say(`Groundwork call from ${q('n') || 'a caller'}.`));

  // Click-to-call: the agent answered their cell; now connect the lead.
  if (route === 'bridge') {
    const a = await loadAct();
    if (a) { a.status = 'connecting'; await saveActivity(db, a); }
    return twimlOut(say(`Connecting you to ${q('n') || 'your contact'}.`) + dial({ callerId: q('biz'), number: q('to'), action: `${site}/api/twilio/dialdone?o=${encodeURIComponent(org)}&a=${q('a')}&dir=out`, timeout: 30 }));
  }

  // The second leg ended: log how it went. Missed incoming calls go to voicemail.
  if (route === 'dialdone') {
    const a = await loadAct();
    const st = params.DialCallStatus, dur = Number(params.DialCallDuration || 0);
    const inbound = q('dir') === 'in';
    if (a) {
      if (st === 'completed') Object.assign(a, { status: 'completed', outcome: 'Talked', duration: dur, body: `${inbound ? 'Incoming' : 'Outgoing'} call · ${fmtDur(dur)}` });
      else if (inbound) Object.assign(a, { status: 'missed', outcome: 'Missed', body: 'Missed call' });
      else Object.assign(a, { status: st || 'no-answer', outcome: st === 'busy' ? 'Busy' : 'No Answer', body: 'Outgoing call · no answer' });
      delete a.live;
      await saveActivity(db, a);
      if (inbound && st !== 'completed') await markUnread(db, a.contactId);
    }
    if (inbound && st !== 'completed') return twimlOut(say('Sorry we missed your call. Please leave a message after the tone.') + record({ action: `${site}/api/twilio/voicemail?o=${encodeURIComponent(org)}&a=${q('a')}` }));
    return twimlOut(hangup());
  }

  if (route === 'voicemail') {
    const a = await loadAct();
    if (a && params.RecordingSid && Number(params.RecordingDuration || 0) > 1) {
      Object.assign(a, { status: 'voicemail', outcome: 'Left Message', recording: params.RecordingSid, duration: Number(params.RecordingDuration || 0), body: `Voicemail · ${fmtDur(params.RecordingDuration)}` });
      delete a.live;
      await saveActivity(db, a);
      await markUnread(db, a.contactId);
    }
    return twimlOut(say('Thank you. Goodbye.') + hangup());
  }

  // Click-to-call: the agent's own phone never picked up.
  if (route === 'callstatus') {
    const a = await loadAct();
    if (a && (a.status === 'calling' || a.live) && ['no-answer', 'busy', 'failed', 'canceled'].includes(params.CallStatus)) {
      Object.assign(a, { status: params.CallStatus, outcome: 'No Answer', body: 'Call didn’t connect — your cell didn’t pick up' });
      delete a.live;
      await saveActivity(db, a);
    } else if (a && a.live) { delete a.live; await saveActivity(db, a); }
    return new Response(null, { status: 204 });
  }
  return null;
}
