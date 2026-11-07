// Sending email and texts from Groundwork, and receiving texts back.
//  - /api/comm/*      (signed-in): status, send email, send text
//  - /api/twilio/*    (Twilio only, signature checked): incoming texts, delivery status
import { createHmac, timingSafeEqual } from 'node:crypto';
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
export async function handleComm(req, ctx) {
  const { me, db, mail, sms, json, readBody, authUsers = {}, mailDomains = [], fallbackFrom, origin } = ctx;
  const route = new URL(req.url).pathname.replace(/^\/api\/comm\/?/, '').replace(/\/$/, '');
  const myDomain = (me.email.split('@')[1] || '').toLowerCase();
  const ownAddress = mailDomains.includes(myDomain);
  if (route === 'status' && req.method === 'GET') {
    return json({ email: !!mail, emailFrom: mail ? (ownAddress ? `${me.name} <${me.email}>` : `${me.name} via Groundwork`) : null, text: !!sms, textNumber: sms?.number || null });
  }
  if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
  const { data } = await readBody(req);
  const rows = await db.all();
  const access = makeAccess(me, rows, authUsers);
  const contact = rows.find((r) => r.kind === 'contacts' && r.id === data.contactId)?.data;
  if (!contact || !access.allowedContact(contact.id)) return json({ error: 'Person not found.' }, 404);
  const by = access.myId;

  if (route === 'email') {
    if (!mail) return json({ error: 'Email isn’t set up yet.' }, 503);
    const to = str(data.to, 200).toLowerCase();
    if (!(contact.emails || []).some((e) => String(e.v).toLowerCase() === to)) return json({ error: 'Pick one of this person’s email addresses.' }, 400);
    const subject = str(data.subject, 200), body = str(data.body, 20000);
    if (!subject) return json({ error: 'Add a subject.' }, 400);
    if (!body) return json({ error: 'Write a message.' }, 400);
    // Agents on a verified domain send as themselves; anyone else sends "via Groundwork" with replies to them.
    const from = ownAddress ? `${me.name} <${me.email}>` : fallbackFrom.replace(/^[^<]*</, `${me.name} via Groundwork <`);
    const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14.5px;line-height:1.5;color:#1d232a">${esc(body).replace(/\n/g, '<br>')}</div>`;
    const ok = await mail.send({ from, to, subject, html, text: body, replyTo: me.email, bcc: data.copyMe ? me.email : undefined });
    if (!ok) return json({ error: 'The email didn’t send. Try again in a minute.' }, 502);
    const activity = act(contact.id, 'email', body, { dir: 'out', subject, by, to, sent: true });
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

export async function handleTwilio(req, { db, token }) {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/twilio\/?/, '');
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
