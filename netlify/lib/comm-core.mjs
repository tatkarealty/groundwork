// Sending email and texts from Groundwork, and receiving texts back.
//  - /api/comm/*      (signed-in): status, connect a mailbox, send email (now or later), blasts, send text
//  - /api/twilio/*    (Twilio only, signature checked): incoming texts, delivery status
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { PROVIDERS, providerReady, getMailbox, putMailbox, publicMailbox, mailboxKey, authUrl, readState, finishOAuth, deliver, runOutbox, ATTACH_EACH, ATTACH_TOTAL, rid } from './mail-core.mjs';
import { safeName } from './storage.mjs';
import { makeAccess } from './access.mjs';
import { reducer, act } from '../../src/store.js';
import { fromRecords, diff } from '../../src/records.js';
import { uid, iso } from '../../src/lib.js';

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
  const { me, db, mail, sms, json, readBody, authUsers = {}, mailDomains = [], origin, env = {}, kv, secret, storage } = ctx;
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
  if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
  const { data } = await readBody(req);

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

export async function handleTwilio(req, { db, token }) {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^(\/o\/[^/]+)?\/api\/twilio\/?/, '');
  if (req.method !== 'POST' || !token) return new Response('Not found', { status: 404 });
  const params = Object.fromEntries(new URLSearchParams(await req.text()));
  // Twilio signs the exact public URL it called; check that (and the forwarded host, behind proxies).
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const urls = [req.url, host ? `https://${host}${url.pathname}${url.search}` : null].filter(Boolean);
  if (!urls.some((u) => validSignature(token, u, params, req.headers.get('x-twilio-signature')))) return new Response('Bad signature', { status: 403 });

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
      c = { id: uid('c'), first: '', last: '', stage: 'Lead', source: 'Text message', phones: [{ v: from, label: 'Mobile' }], emails: [], address: '', lender: '', timeframe: '', priceMin: null, priceMax: null, tags: [], background: '', details: {}, sides: ['res'], created: iso(Date.now()), lastComm: null, runs: [], unread: false };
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
