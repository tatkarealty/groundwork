// Email from Groundwork:
//  - Each user can connect their own mailbox (Outlook / Microsoft 365, or Gmail). Email then goes out
//    through that mailbox (it shows in their Sent folder) and replies from leads sync back in.
//  - Without a connected mailbox, email goes out through Resend from their own address (if the
//    domain is verified there) or "Name via Groundwork".
//  - Opens are tracked; link clicks only on blasts and plan emails (one-to-one emails keep real links); scheduled emails, email blasts and automated action-plan emails
//    wait in an outbox that a scheduled function works through every few minutes.
import { createHmac, createHash, createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from 'node:crypto';
import { reducer, act } from '../../src/store.js';
import { fromRecords, diff } from '../../src/records.js';
import { fill, iso } from '../../src/lib.js';

const low = (v) => String(v || '').trim().toLowerCase();
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const rid = (p, n = 6) => p + randomBytes(n).toString('hex');
const nowIso = () => new Date().toISOString();
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
export const ATTACH_EACH = 3 * 1024 * 1024; // Outlook's simple send takes files up to 3 MB each
export const ATTACH_TOTAL = 10 * 1024 * 1024;
const GRAPH_SIMPLE = 3 * 1024 * 1024; // Outlook's one-call send is limited to about 4 MB per request
const GRAPH_CHUNK = 320 * 1024 * 10; // upload-session chunks must be multiples of 320 KB
const GMAIL_SIMPLE = 4 * 1024 * 1024;
export const BATCH = 40; // emails sent per scheduled run

/* =================== providers =================== */
export const PROVIDERS = {
  microsoft: {
    label: 'Outlook',
    auth: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scope: 'offline_access openid email User.Read Mail.Send Mail.Read Calendars.ReadWrite',
    env: ['MS_CLIENT_ID', 'MS_CLIENT_SECRET'],
  },
  google: {
    label: 'Gmail',
    auth: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    scope: 'openid email https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.freebusy',
    extra: { access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' },
    env: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  },
};
export const providerReady = (env, p) => PROVIDERS[p] && PROVIDERS[p].env.every((k) => env[k]);
const creds = (env, p) => ({ id: env[PROVIDERS[p].env[0]], secret: env[PROVIDERS[p].env[1]] });
export const redirectUri = (origin, p) => `${new URL(origin).origin}/api/comm/callback/${p}`;

/* =================== small crypto helpers =================== */
const mac = (secret, label, text) => createHmac('sha256', label + '|' + secret).update(text).digest('base64url');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const b64u = (s) => Buffer.from(s).toString('base64url');
const unb64u = (s) => Buffer.from(String(s), 'base64url').toString('utf8');

// OAuth state: who asked, for which provider, expiring in 10 minutes.
export function oauthState(secret, email, provider, now = Date.now()) {
  const body = b64u(JSON.stringify({ e: low(email), p: provider, n: randomBytes(8).toString('hex'), x: now + 600000 }));
  return body + '.' + mac(secret, 'oauth', body);
}
export function readState(secret, state, now = Date.now()) {
  const [body, sig] = String(state || '').split('.');
  if (!body || !sig || !same(sig, mac(secret, 'oauth', body))) return null;
  try { const d = JSON.parse(unb64u(body)); return d.x > now ? d : null; } catch { return null; }
}

// Mailbox tokens are encrypted at rest (AES-256-GCM, key derived from the session secret).
const aesKey = (secret) => createHash('sha256').update('mailbox|' + secret).digest();
export function seal(secret, obj) {
  const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', aesKey(secret), iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
}
export function unseal(secret, text) {
  try {
    const [iv, tag, data] = String(text).split('.').map((s) => Buffer.from(s, 'base64url'));
    const d = createDecipheriv('aes-256-gcm', aesKey(secret), iv); d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(data), d.final()]).toString('utf8'));
  } catch { return null; }
}
export const mailboxKey = (email) => 'mailbox:' + createHash('sha256').update(low(email)).digest('hex').slice(0, 24);

// kv: { get(key), set(key, value), delete(key), list(prefix) -> keys }
export async function getMailbox(kv, secret, email) { const raw = await kv.get(mailboxKey(email)); return raw ? unseal(secret, raw) : null; }
export async function putMailbox(kv, secret, mb) { await kv.set(mailboxKey(mb.owner), seal(secret, mb)); return mb; }
export const publicMailbox = (mb) => (mb ? { provider: mb.provider, label: PROVIDERS[mb.provider]?.label, address: mb.address, connectedAt: mb.connectedAt, lastSyncAt: mb.lastSyncAt || null, error: mb.error || null, calendar: mb.provider === 'microsoft' ? /Calendars\.ReadWrite/i.test(mb.scope || '') : /calendar/i.test(mb.scope || '') } : null);

/* =================== OAuth =================== */
export function authUrl({ env, origin, secret, email, provider }) {
  const P = PROVIDERS[provider]; const { id } = creds(env, provider);
  const q = new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: redirectUri(origin, provider), scope: P.scope, state: oauthState(secret, email, provider), login_hint: email, ...(P.extra || {}) });
  return P.auth + '?' + q;
}
async function tokenCall(env, provider, params, fetchImpl) {
  const { id, secret } = creds(env, provider);
  const r = await fetchImpl(PROVIDERS[provider].token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: id, client_secret: secret, ...params }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw Object.assign(new Error(d.error_description || d.error || 'The mailbox didn’t connect.'), { status: 400, code: d.error });
  return d;
}
export async function finishOAuth({ env, origin, provider, code, owner, fetchImpl = fetch }) {
  const d = await tokenCall(env, provider, { code, grant_type: 'authorization_code', redirect_uri: redirectUri(origin, provider), ...(provider === 'microsoft' ? { scope: PROVIDERS.microsoft.scope } : {}) }, fetchImpl);
  if (!d.refresh_token) throw Object.assign(new Error('The mailbox didn’t give Groundwork offline access. Try connecting again.'), { status: 400 });
  let address = '';
  if (provider === 'microsoft') { const me = await (await fetchImpl('https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName', { headers: { Authorization: 'Bearer ' + d.access_token } })).json(); address = me.mail || me.userPrincipalName || ''; }
  else { const me = await (await fetchImpl('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers: { Authorization: 'Bearer ' + d.access_token } })).json(); address = me.emailAddress || ''; }
  const at = nowIso();
  return { owner: low(owner), provider, address: low(address), scope: String(d.scope || ''), access: d.access_token, refresh: d.refresh_token, exp: Date.now() + (Number(d.expires_in) || 3600) * 1000, connectedAt: at, cursor: { inbox: at, sent: at }, error: null };
}
// A fresh access token (refreshing and saving the mailbox if needed).
export async function accessToken({ env, kv, secret, mb, fetchImpl = fetch }) {
  if (mb.access && mb.exp > Date.now() + 120000) return mb.access;
  try {
    const d = await tokenCall(env, mb.provider, { grant_type: 'refresh_token', refresh_token: mb.refresh, ...(mb.provider === 'microsoft' ? { scope: PROVIDERS.microsoft.scope } : {}) }, fetchImpl);
    Object.assign(mb, { access: d.access_token, refresh: d.refresh_token || mb.refresh, exp: Date.now() + (Number(d.expires_in) || 3600) * 1000, error: null });
    await putMailbox(kv, secret, mb);
    return mb.access;
  } catch (e) {
    mb.error = /invalid_grant|interaction_required|consent/i.test(e.code || e.message) ? 'Reconnect your mailbox — access was revoked or expired.' : 'Couldn’t reach your mailbox.';
    await putMailbox(kv, secret, mb).catch(() => {});
    throw Object.assign(new Error(mb.error), { status: 502 });
  }
}

/* =================== building the message =================== */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Plain text in, simple HTML out (links made clickable).
export function textToHtml(text) {
  return esc(text).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, '<a href="$1">$1</a>').replace(/\n/g, '<br>');
}
// Tracking links: opens (a 1x1 image) and clicks (a signed redirect).
export const trackToken = (secret, id) => `${id}.${mac(secret, 'track', id).slice(0, 22)}`;
export function readTrack(secret, token) { const [id, sig] = String(token || '').split('.'); return id && sig && same(sig, mac(secret, 'track', id).slice(0, 22)) ? id : null; }
export const clickSig = (secret, id, url) => mac(secret, 'click', id + '|' + url).slice(0, 22);
export const unsubToken = (secret, contactId, email) => `${b64u(contactId + '|' + low(email))}.${mac(secret, 'unsub', contactId + '|' + low(email)).slice(0, 22)}`;
export function readUnsub(secret, token) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const raw = unb64u(body);
  if (!same(sig, mac(secret, 'unsub', raw).slice(0, 22))) return null;
  const i = raw.indexOf('|'); return { contactId: raw.slice(0, i), email: raw.slice(i + 1) };
}

// Puts together the final text + HTML: body, signature, optional unsubscribe footer, tracking.
// clicks: reroute links through Groundwork to count clicks. Only for blasts and plan emails —
// one-to-one emails keep their real links so they look like normal mail to spam filters.
export function compose({ body, signature, track, clicks = true, origin, secret, trackId, unsubscribe, footerAddress }) {
  const sigText = signature ? '\n\n' + signature : '';
  const footText = unsubscribe ? `\n\n—\n${footerAddress ? footerAddress + '\n' : ''}Don’t want these emails? Unsubscribe: ${unsubscribe}` : '';
  const text = body + sigText + footText;
  let html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1d232a">${textToHtml(body)}${signature ? `<br><br><div style="color:#444">${textToHtml(signature)}</div>` : ''}`;
  if (unsubscribe) html += `<div style="margin-top:28px;font-size:11.5px;color:#8a929b">${footerAddress ? esc(footerAddress) + '<br>' : ''}Don’t want these emails? <a href="${esc(unsubscribe)}" style="color:#8a929b">Unsubscribe</a></div>`;
  if (track && trackId) {
    const t = trackToken(secret, trackId);
    if (clicks) html = html.replace(/<a href="([^"]+)">/g, (m, u) => {
      const url = u.replace(/&amp;/g, '&');
      if (url === unsubscribe) return m;
      return `<a href="${origin}/api/t/c/${t}?u=${encodeURIComponent(url)}&s=${clickSig(secret, trackId, url)}">`;
    });
    html += `<img src="${origin}/api/t/o/${t}.gif" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0">`;
  }
  return { text, html: html + '</div>' };
}

// RFC 2822 message for Gmail.
const hdr = (s) => (/[^\x20-\x7e]/.test(s) ? `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=` : s);
const wrap76 = (b64) => b64.replace(/.{1,76}/g, '$&\r\n');
export function mime({ from, to, cc, bcc, subject, text, html, attachments = [], headers = {} }) {
  const b1 = 'gw' + randomBytes(8).toString('hex'), b2 = 'gwa' + randomBytes(8).toString('hex');
  const out = [`From: ${from}`, `To: ${[].concat(to).join(', ')}`, ...(cc?.length ? [`Cc: ${cc.join(', ')}`] : []), ...(bcc ? [`Bcc: ${bcc}`] : []), `Subject: ${hdr(subject)}`, 'MIME-Version: 1.0', ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`), `Content-Type: multipart/mixed; boundary="${b1}"`, '',
    `--${b1}`, `Content-Type: multipart/alternative; boundary="${b2}"`, '',
    `--${b2}`, 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', wrap76(Buffer.from(text).toString('base64')),
    `--${b2}`, 'Content-Type: text/html; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', wrap76(Buffer.from(html).toString('base64')),
    `--${b2}--`];
  for (const a of attachments) out.push(`--${b1}`, `Content-Type: ${a.type || 'application/octet-stream'}; name="${hdr(a.name)}"`, `Content-Disposition: attachment; filename="${hdr(a.name)}"`, 'Content-Transfer-Encoding: base64', '', wrap76(Buffer.from(a.bytes).toString('base64')));
  out.push(`--${b1}--`, '');
  return out.join('\r\n');
}

/* =================== sending =================== */
// Sends one email as `me`. Returns { via, msgId? }.
// `to` is one address or a list; `cc` is an optional list.
export async function sendAs(ctx, me, { to, cc = [], subject, text, html, bcc, attachments = [], gwId }) {
  const { env, kv, secret, mail, mailDomains = [], fallbackFrom = '', fetchImpl = fetch } = ctx;
  const mb = kv ? await getMailbox(kv, secret, me.email) : null;
  const toList = [].concat(to).filter(Boolean);
  const total = attachments.reduce((n, a) => n + (a.bytes?.length || 0), 0);
  if (mb && !mb.error) {
    const token = await accessToken({ env, kv, secret, mb, fetchImpl });
    if (mb.provider === 'microsoft') {
      const rcpt = (list) => list.map((address) => ({ emailAddress: { address } }));
      const fileAtt = (a) => ({ '@odata.type': '#microsoft.graph.fileAttachment', name: a.name, contentType: a.type || 'application/octet-stream', contentBytes: Buffer.from(a.bytes).toString('base64') });
      const message = {
        subject, body: { contentType: 'HTML', content: html }, toRecipients: rcpt(toList),
        ...(cc.length ? { ccRecipients: rcpt(cc) } : {}),
        ...(bcc ? { bccRecipients: rcpt([bcc]) } : {}),
        internetMessageHeaders: [{ name: 'X-Groundwork-Id', value: gwId }],
      };
      const fail = async (r) => { const t = await r.text().catch(() => ''); console.error('graph send failed', r.status, t.slice(0, 300)); throw Object.assign(new Error(r.status === 403 ? 'Outlook refused to send. Reconnect your mailbox.' : 'Outlook didn’t send it. Try again in a minute.'), { status: 502 }); };
      if (total <= GRAPH_SIMPLE) {
        const r = await fetchImpl('https://graph.microsoft.com/v1.0/me/sendMail', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ message: { ...message, ...(attachments.length ? { attachments: attachments.map(fileAtt) } : {}) }, saveToSentItems: true }) });
        if (!r.ok) await fail(r);
        return { via: 'outlook' };
      }
      // Bigger files: save a draft, add each file (large ones through an upload session), then send it.
      const G = 'https://graph.microsoft.com/v1.0/me/messages';
      const H = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
      const dr = await fetchImpl(G, { method: 'POST', headers: H, body: JSON.stringify(message) });
      if (!dr.ok) await fail(dr);
      const draft = await dr.json();
      for (const a of attachments) {
        const bytes = Buffer.from(a.bytes);
        if (bytes.length < GRAPH_SIMPLE) {
          const r = await fetchImpl(`${G}/${draft.id}/attachments`, { method: 'POST', headers: H, body: JSON.stringify(fileAtt(a)) });
          if (!r.ok) await fail(r);
          continue;
        }
        const sr = await fetchImpl(`${G}/${draft.id}/attachments/createUploadSession`, { method: 'POST', headers: H, body: JSON.stringify({ AttachmentItem: { attachmentType: 'file', name: a.name, size: bytes.length, contentType: a.type || 'application/octet-stream' } }) });
        if (!sr.ok) await fail(sr);
        const { uploadUrl } = await sr.json();
        for (let start = 0; start < bytes.length; start += GRAPH_CHUNK) {
          const part = bytes.subarray(start, Math.min(start + GRAPH_CHUNK, bytes.length));
          const r = await fetchImpl(uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'Content-Range': `bytes ${start}-${start + part.length - 1}/${bytes.length}` }, body: part });
          if (!r.ok) await fail(r);
        }
      }
      const r = await fetchImpl(`${G}/${draft.id}/send`, { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
      if (!r.ok) await fail(r);
      return { via: 'outlook' };
    }
    const raw = mime({ from: me.name ? `${hdr(me.name)} <${mb.address}>` : mb.address, to: toList, cc, bcc, subject, text, html, attachments, headers: { 'X-Groundwork-Id': gwId } });
    // Gmail's JSON send takes small messages; bigger ones go to its upload endpoint as raw email.
    const r = raw.length > GMAIL_SIMPLE
      ? await fetchImpl('https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'message/rfc822' }, body: raw })
      : await fetchImpl('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: Buffer.from(raw).toString('base64url') }) });
    if (!r.ok) { const t = await r.text(); console.error('gmail send failed', r.status, t.slice(0, 300)); throw Object.assign(new Error('Gmail didn’t send it. Try again, or reconnect your mailbox.'), { status: 502 }); }
    const d = await r.json().catch(() => ({}));
    return { via: 'gmail', msgId: d.id };
  }
  if (!mail) throw Object.assign(new Error('Email isn’t set up. Connect your mailbox in Email settings.'), { status: 400 });
  const own = mailDomains.includes((low(me.email).split('@')[1] || ''));
  const from = own ? `${me.name || me.email} <${me.email}>` : fallbackFrom.replace(/^[^<]*</, `${me.name || 'Groundwork'} via Groundwork <`);
  const ok = await mail.send({ from, to: toList, cc, subject, html, text, replyTo: me.email, bcc, attachments: attachments.map((a) => ({ filename: a.name, content: Buffer.from(a.bytes).toString('base64') })), headers: { 'X-Groundwork-Id': gwId } });
  if (!ok) throw Object.assign(new Error('The email didn’t send. Try again in a minute.'), { status: 502 });
  return { via: 'resend' };
}

/* =================== reading a mailbox =================== */
// Keeps only the new part of a reply.
export function stripQuote(t) {
  const lines = String(t || '').replace(/\r/g, '').split('\n');
  const out = [];
  for (const l of lines) {
    if (/^On .{4,200}wrote:\s*$/.test(l) || /^-{2,}\s*Original Message/i.test(l) || /^_{6,}\s*$/.test(l) || (/^From: .+/.test(l) && out.some((x) => x.trim()))) break;
    if (/^>/.test(l)) continue;
    out.push(l);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 6000);
}
const addr = (s) => { const m = /<([^>]+)>/.exec(String(s || '')); return low(m ? m[1] : s); };
const addrs = (s) => String(s || '').split(',').map(addr).filter((x) => EMAIL.test(x));

// New messages since the cursor: [{ id, dir, from, to[], subject, text, at, gw }].
export async function fetchNew({ env, kv, secret, mb, fetchImpl = fetch }) {
  const token = await accessToken({ env, kv, secret, mb, fetchImpl });
  const H = { Authorization: 'Bearer ' + token };
  const out = [];
  if (mb.provider === 'microsoft') {
    for (const [folder, field, dir] of [['inbox', 'receivedDateTime', 'in'], ['sentitems', 'sentDateTime', 'out']]) {
      const since = mb.cursor?.[dir === 'in' ? 'inbox' : 'sent'] || mb.connectedAt;
      const q = `?$filter=${field} gt ${since}&$orderby=${field} asc&$top=50&$select=id,internetMessageId,subject,from,toRecipients,ccRecipients,${field},body,internetMessageHeaders`;
      const r = await fetchImpl(`https://graph.microsoft.com/v1.0/me/mailFolders/${folder}/messages${q}`, { headers: { ...H, Prefer: 'outlook.body-content-type="text"' } });
      if (!r.ok) throw Object.assign(new Error('Outlook sync failed ' + r.status), { status: 502 });
      for (const m of (await r.json()).value || []) {
        out.push({ id: m.internetMessageId || m.id, dir, from: low(m.from?.emailAddress?.address), to: [...(m.toRecipients || []), ...(m.ccRecipients || [])].map((x) => low(x.emailAddress?.address)), subject: m.subject || '', text: m.body?.content || '', at: m[field], gw: (m.internetMessageHeaders || []).some((h) => low(h.name) === 'x-groundwork-id') });
      }
    }
  } else {
    for (const [label, dir] of [['inbox', 'in'], ['sent', 'out']]) {
      const since = mb.cursor?.[dir === 'in' ? 'inbox' : 'sent'] || mb.connectedAt;
      const r = await fetchImpl(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=50&q=${encodeURIComponent(`in:${label} after:${Math.floor(new Date(since).getTime() / 1000)}`)}`, { headers: H });
      if (!r.ok) throw Object.assign(new Error('Gmail sync failed ' + r.status), { status: 502 });
      for (const { id } of (await r.json()).messages || []) {
        const m = await (await fetchImpl(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`, { headers: H })).json();
        const hs = Object.fromEntries((m.payload?.headers || []).map((h) => [low(h.name), h.value]));
        const at = new Date(Number(m.internalDate) || hs.date).toISOString();
        if (at <= since) continue;
        const part = (p) => (p?.mimeType === 'text/plain' && p.body?.data ? p : (p?.parts || []).map(part).find(Boolean));
        const tp = part(m.payload);
        out.push({ id: hs['message-id'] || m.id, dir, from: addr(hs.from), to: [...addrs(hs.to), ...addrs(hs.cc)], subject: hs.subject || '', text: tp ? Buffer.from(tp.body.data, 'base64url').toString('utf8') : m.snippet || '', at, gw: !!hs['x-groundwork-id'] });
      }
    }
  }
  return out;
}

// Logs new mailbox messages on the matching people's timelines. Returns how many were logged.
export async function syncMailbox(ctx, mb, rows) {
  const { db, kv, secret } = ctx;
  const msgs = await fetchNew({ ...ctx, mb });
  if (!msgs.length) { mb.lastSyncAt = nowIso(); await putMailbox(kv, secret, mb); return 0; }
  const before = fromRecords(rows);
  let s = { ...before, me: before.users[0]?.id || 'u1', sample: false };
  const seen = new Set(s.activities.map((a) => a.msgId).filter(Boolean));
  const byEmail = new Map();
  for (const c of s.contacts) for (const e of c.emails || []) if (c.stage !== 'Trash') byEmail.set(low(e.v), c);
  const owner = s.users.find((u) => low(u.email) === mb.owner);
  let n = 0;
  for (const m of msgs.sort((a, b) => a.at.localeCompare(b.at))) {
    const k = m.dir === 'in' ? 'inbox' : 'sent';
    mb.cursor = { ...(mb.cursor || {}) };
    if (!mb.cursor[k] || m.at > mb.cursor[k]) mb.cursor[k] = m.at;
    if (seen.has(m.id) || m.gw) continue; // already logged, or sent from Groundwork (logged when sent)
    const targets = m.dir === 'in' ? [byEmail.get(m.from)].filter(Boolean) : m.to.map((x) => byEmail.get(x)).filter(Boolean);
    for (const c of [...new Set(targets)]) {
      const body = stripQuote(m.text) || '(no text)';
      // Keep the whole email too (earlier messages quoted below the reply), so it can be expanded.
      const whole = String(m.text || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 20000);
      const full = whole.length > body.length + 40 ? whole : undefined;
      s = reducer(s, { type: 'activity/add', activity: act(c.id, 'email', body, { ...(full ? { full } : {}), dir: m.dir, subject: m.subject.slice(0, 300), by: m.dir === 'out' ? owner?.id || null : null, msgId: m.id, at: m.at, synced: mb.provider, ...(m.dir === 'in' ? { from: m.from } : { to: m.to.find((x) => byEmail.get(x) === c) }) }) });
      n++;
    }
    seen.add(m.id);
  }
  const out = diff(before, s);
  if (out.upserts.length) await db.upsert(out.upserts, 'mail-sync');
  mb.lastSyncAt = nowIso(); mb.error = null;
  await putMailbox(kv, secret, mb);
  return n;
}

/* =================== outbox =================== */
// Loads attachments for an email from storage.
export async function loadAttachments(storage, list = []) {
  const out = [];
  for (const a of list) out.push({ name: a.name, type: a.type, bytes: await storage.get(a.path) });
  return out;
}

const userBy = (s, email) => s.users.find((u) => low(u.email) === low(email));

// Sends one prepared email for a contact and logs it. Returns the activity.
export async function deliver(ctx, { me, contact, to, subject, body, attachments = [], bcc, marketing, blastId, runId, taskId, s }) {
  const { secret, origin, storage } = ctx;
  const meUser = userBy(s, me.email) || {};
  const track = meUser.trackEmail !== false;
  const trackId = rid('m', 8);
  const settings = s.mailSettings || {};
  const unsubscribe = marketing ? `${origin}/api/t/u/${unsubToken(secret, contact.id, to)}` : null;
  const { text, html } = compose({ body, signature: meUser.signature || '', track, clicks: !!marketing, origin, secret, trackId, unsubscribe, footerAddress: settings.footerAddress || '' });
  const files = attachments.length ? await loadAttachments(storage, attachments) : [];
  const sent = await sendAs(ctx, me, { to, subject, text, html, bcc, attachments: files, gwId: trackId });
  return act(contact.id, 'email', body, { dir: 'out', subject, by: meUser.id || null, to, sent: true, via: sent.via, trackId: track ? trackId : null, attachments: attachments.map((a) => ({ name: a.name, size: a.size })), ...(blastId ? { blastId } : {}), ...(runId ? { runId } : {}), ...(taskId ? { taskId } : {}) });
}

const optedOut = (rows, email) => rows.some((r) => r.kind === 'emailoptouts' && r.id === low(email));

// Works through due outbox items and automated plan emails. Called by the scheduled function.
export async function runOutbox(ctx, { now = Date.now(), limit = BATCH } = {}) {
  const { db } = ctx;
  const rows = await db.all();
  const before = fromRecords(rows);
  let s = { ...before, me: before.users[0]?.id || 'u1', sample: false, mailSettings: rows.find((r) => r.kind === 'settings' && r.id === 'mail')?.data || {} };
  const blasts = new Map(rows.filter((r) => r.kind === 'blasts').map((r) => [r.id, r.data]));
  const due = rows.filter((r) => r.kind === 'outbox' && r.data.status === 'scheduled' && new Date(r.data.sendAt).getTime() <= now).sort((a, b) => a.data.sendAt.localeCompare(b.data.sendAt)).slice(0, limit);
  let sent = 0, failed = 0;
  const blastCounts = {};
  for (const r of due) {
    const o = r.data;
    const row = await db.get('outbox', o.id);
    if (!row || row.data.status !== 'scheduled') continue;
    if (!(await db.replaceIf('outbox', o.id, { ...row.data, status: 'sending', claimedAt: nowIso() }, row.updated_at, 'outbox'))) continue;
    const contact = s.contacts.find((c) => c.id === o.contactId);
    const b = o.blastId ? blasts.get(o.blastId) : null;
    let status = 'sent', error = null, activityId = null;
    try {
      if (!contact) throw new Error('That person was deleted.');
      if ((b || o.marketing) && optedOut(rows, o.to)) throw new Error('Unsubscribed');
      const agent = userBy(s, o.by.email);
      const subject = b ? fill(b.subject, contact, agent) : o.subject;
      const body = b ? fill(b.body, contact, agent) : o.body;
      const a = await deliver(ctx, { me: o.by, contact, to: o.to, subject, body, attachments: b?.attachments || o.attachments || [], bcc: o.bcc, marketing: !!b || !!o.marketing, blastId: o.blastId, s });
      s = reducer(s, { type: 'activity/add', activity: a });
      activityId = a.id; sent++;
    } catch (e) { status = e.message === 'Unsubscribed' ? 'skipped' : 'failed'; error = e.message; failed++; }
    if (o.blastId) { blastCounts[o.blastId] ||= { sent: 0, failed: 0, skipped: 0 }; blastCounts[o.blastId][status === 'sent' ? 'sent' : status]++; }
    const cur = await db.get('outbox', o.id);
    await db.replaceIf('outbox', o.id, { ...cur.data, status, error, activityId, sentAt: status === 'sent' ? nowIso() : null }, cur.updated_at, 'outbox');
  }
  // Automated action-plan emails that are due.
  const runs = new Map(); for (const c of s.contacts) for (const r of c.runs || []) runs.set(r.id, r);
  const auto = s.tasks.filter((t) => t.auto && !t.done && !t.autoError && t.type === 'Email' && new Date(t.due).getTime() <= now && runs.get(t.runId)?.status === 'running').slice(0, Math.max(0, limit - sent));
  for (const t of auto) {
    const contact = s.contacts.find((c) => c.id === t.contactId);
    const agent = s.users.find((u) => u.id === (t.agentId || contact?.agentId));
    const to = contact?.emails?.[0]?.v;
    let patch;
    try {
      if (!contact || !to) throw new Error('No email address');
      if (optedOut(rows, to)) throw new Error('Unsubscribed from marketing email');
      if (!agent?.email) throw new Error('No agent to send from');
      const a = await deliver(ctx, { me: { email: agent.email, name: agent.name }, contact, to, subject: t.subject || t.title, body: t.body, marketing: true, runId: t.runId, taskId: t.id, s });
      s = reducer(s, { type: 'activity/add', activity: a });
      patch = { done: true, doneAt: nowIso(), autoSent: a.id };
      sent++;
    } catch (e) { patch = { autoError: e.message }; failed++; }
    s = { ...s, tasks: s.tasks.map((x) => (x.id === t.id ? { ...x, ...patch } : x)) };
  }
  const out = diff(before, s);
  if (out.upserts.length) await db.upsert(out.upserts, 'outbox');
  for (const [id, c] of Object.entries(blastCounts)) {
    for (let i = 0; i < 5; i++) {
      const cur = await db.get('blasts', id); if (!cur) break;
      const st = { ...cur.data.stats || {} };
      for (const k of Object.keys(c)) st[k] = (st[k] || 0) + c[k];
      if (await db.replaceIf('blasts', id, { ...cur.data, stats: st }, cur.updated_at, 'outbox')) break;
    }
  }
  return { sent, failed };
}

/* =================== tracking (public) =================== */
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
async function bump(db, trackId, fn) {
  for (let i = 0; i < 5; i++) {
    const cur = await db.get('emailstats', trackId);
    if (!cur) { await db.upsert([{ kind: 'emailstats', id: trackId, data: fn({ id: trackId, opens: 0, clicks: [] }) }], 'track'); return; }
    if (await db.replaceIf('emailstats', trackId, fn(structuredClone(cur.data)), cur.updated_at, 'track')) return;
  }
}
const page = (title, body) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>body{margin:0;background:#f3f5f7;font:15px/1.5 Arial,Helvetica,sans-serif;color:#1d232a}.c{max-width:460px;margin:60px auto;background:#fff;border:1px solid #e3e7eb;border-radius:12px;padding:28px}h1{font-size:20px;margin:0 0 8px}button{background:#0099d7;color:#fff;border:0;border-radius:7px;padding:11px 20px;font-weight:bold;font-size:15px;cursor:pointer}p{color:#5d6670}</style></head><body><div class="c">${body}</div></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' } });

export async function handleTrack(req, { db, secret }) {
  const url = new URL(req.url);
  const [kind, token0] = url.pathname.replace(/^(\/o\/[^/]+)?\/api\/t\/?/, '').split('/');
  if (kind === 'o') {
    const id = readTrack(secret, String(token0 || '').replace(/\.gif$/, ''));
    if (id) await bump(db, id, (d) => ({ ...d, opens: (d.opens || 0) + 1, firstOpen: d.firstOpen || nowIso(), lastOpen: nowIso() })).catch(() => {});
    return new Response(GIF, { headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'no-store, max-age=0' } });
  }
  if (kind === 'c') {
    const id = readTrack(secret, token0);
    const u = url.searchParams.get('u') || '';
    if (!id || !/^https?:\/\//i.test(u) || !same(url.searchParams.get('s') || '', clickSig(secret, id, u))) return new Response('Link not valid', { status: 400 });
    await bump(db, id, (d) => ({ ...d, clicks: [...(d.clicks || []), { url: u.slice(0, 500), at: nowIso() }].slice(-50), firstOpen: d.firstOpen || nowIso(), opens: Math.max(d.opens || 0, 1) })).catch(() => {});
    return new Response(null, { status: 302, headers: { Location: u, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  }
  if (kind === 'u') {
    const who = readUnsub(secret, token0);
    if (!who) return page('Link not valid', '<h1>This link isn’t valid</h1><p>Reply to the email and ask to be removed instead.</p>');
    // Link checkers open links; only a button press unsubscribes.
    if (req.method === 'POST') {
      await db.upsert([{ kind: 'emailoptouts', id: who.email, data: { id: who.email, contactId: who.contactId, at: nowIso() } }], 'unsubscribe');
      const c = await db.get('contacts', who.contactId);
      if (c) { const note = act(who.contactId, 'note', `Unsubscribed from marketing emails (${who.email}).`, { by: null }); await db.upsert([{ kind: 'activities', id: note.id, data: note }], 'unsubscribe'); }
      return page('Unsubscribed', '<h1>You’re unsubscribed</h1><p>You won’t get any more marketing emails at <b>' + esc(who.email) + '</b>. You may still get replies to emails you send.</p>');
    }
    return page('Unsubscribe', `<h1>Unsubscribe?</h1><p>Stop marketing emails to <b>${esc(who.email)}</b>.</p><form method="post"><button type="submit">Unsubscribe</button></form>`);
  }
  return new Response('Not found', { status: 404 });
}
export { rid, EMAIL, low, str, iso };
