// Groundwork e-sign.
//  - /api/esign/*  (signed-in team): create a signing request, get links, remind, void, verify, download.
//  - /sign/*       (public, by link): the signer's view, consent, finish, decline, download.
// Signing links are HMAC tokens tied to one signer; rotating the signer's nonce kills old links.
// Every step is stamped here on the server with time, IP and device, and the finished PDF
// gets a Certificate of Completion plus a SHA-256 fingerprint stored with the envelope.
import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { makeAccess } from './access.mjs';
import { safeName } from './storage.mjs';
import { stampPdf, azDate } from './esign-pdf.mjs';
import { emailHtml, emailText } from './mail.mjs';
import { FIELD_TYPES, MAX_SIGNERS, MAX_FIELDS } from '../../src/esigndata.js';

const rid = (p, n = 6) => p + randomBytes(n).toString('hex');
const nowIso = () => new Date().toISOString();
export const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const str = (v, max) => String(v ?? '').trim().slice(0, max);

export class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }

/* ---------- tokens ---------- */
const mac = (secret, envId, sid, nonce) => createHmac('sha256', 'esign|' + secret).update(`${envId}|${sid}|${nonce}`).digest('base64url');
export const signerToken = (secret, env, s) => `${env.id}.${s.id}.${mac(secret, env.id, s.id, s.nonce)}`;
export function parseToken(t) {
  const m = /^(env[0-9a-f]{12})\.(s[0-9a-f]{8})\.([\w-]{43})$/.exec(String(t || ''));
  return m ? { envId: m[1], signerId: m[2], sig: m[3] } : null;
}
const sameMac = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
export const signUrl = (origin, secret, env, s) => `${origin}/sign/${signerToken(secret, env, s)}`;

// What the browser may see about an envelope (no link secrets).
export const publicEnvelope = (env) => ({ ...env, signers: env.signers.map(({ nonce, ...s }) => s) });

/* ---------- safe read-modify-write ---------- */
export async function mutate(db, kind, id, by, fn) {
  for (let i = 0; i < 6; i++) {
    const row = await db.get(kind, id);
    if (!row) throw new Fail(404, 'Not found.');
    const next = await fn(structuredClone(row.data));
    if (!next) return row.data;
    if (await db.replaceIf(kind, id, next, row.updated_at, by)) return next;
    await new Promise((r) => setTimeout(r, 60 + Math.random() * 240));
  }
  throw new Fail(409, 'Someone else is updating this right now. Try again.');
}

const clientIp = (req) => req.headers.get('x-nf-client-connection-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || null;
const device = (req) => str(req.headers.get('user-agent'), 300) || null;
const ev = (text, extra = {}) => ({ at: nowIso(), text, ...extra });

/* ---------- emails ---------- */
async function sendInvite(mail, env, s, url) {
  const c = { heading: `${env.createdBy.name || 'Your agent'} sent you a document to sign`, lines: [`Document: ${env.name}`, ...(env.message ? [env.message] : []), 'Click below to review and sign. It only takes a minute and works on your phone.'], button: 'Review and sign', url, footer: `This link is just for you (${s.email}) — please don't forward it. Questions? Reply to this email to reach ${env.createdBy.name || 'your agent'}.` };
  return mail.send({ to: s.email, subject: `Please sign: ${env.name}`, html: emailHtml(c), text: emailText(c), replyTo: env.createdBy.email });
}
// Email attachments: Resend allows 40 MB per email after encoding, so attach files up to 25 MB.
const ATTACH_MAX = 25 * 1024 * 1024;
// Signed copies keep the original file name with "signed" added: contract.pdf -> contract - signed.pdf
export const signedName = (env) => `${String(env.fileName || env.name || 'document').replace(/\.pdf$/i, '')} - signed.pdf`.replace(/[\\/:*?"<>|]+/g, '');
const pdfName = signedName;
async function sendCompleted(mail, env, to, url, isSender, pdf) {
  const attached = pdf && pdf.length <= ATTACH_MAX;
  const c = {
    heading: 'Everyone has signed',
    lines: [`${env.name} is complete.`, attached ? 'The signed copy is attached to this email, including the Certificate of Completion.' : '', isSender ? 'It has also been added to the transaction file and is waiting on broker review.' : 'Keep it for your records. You can also download it any time with the button below.'].filter(Boolean),
    button: isSender ? 'Open in Groundwork' : 'Download signed copy', url,
    footer: 'The Certificate of Completion shows when and how each person signed.',
  };
  const msg = { to, subject: `Completed: ${env.name}`, html: emailHtml(c), text: emailText(c), replyTo: isSender ? undefined : env.createdBy.email };
  if (attached && (await mail.send({ ...msg, attachments: [{ filename: pdfName(env), content: Buffer.from(pdf).toString('base64') }] }))) return true;
  // If the attachment was refused, still send the email with the download button.
  if (attached) { msg.html = msg.html.replace('The signed copy is attached to this email, including the Certificate of Completion.', ''); msg.text = msg.text.replace('The signed copy is attached to this email, including the Certificate of Completion.\n', ''); }
  return mail.send(msg);
}

/* ---------- finishing: stamp the PDF and file it ---------- */
export async function maybeFinalize({ db, storage, mail, origin, secret }, envId) {
  // Claim the job so only one request builds the PDF.
  const claimedAt = nowIso();
  const env = await mutate(db, 'envelopes', envId, 'esign', (e) => {
    const stale = e.status === 'finalizing' && Date.now() - new Date(e.finalizingAt || 0) > 120000;
    if (!(e.status === 'sent' || stale) || !e.signers.every((s) => s.status === 'signed')) return null;
    return { ...e, status: 'finalizing', finalizingAt: claimedAt };
  });
  if (env.status !== 'finalizing' || env.finalizingAt !== claimedAt) return env;
  try {
    const bytes = await storage.get(env.originalPath);
    if (sha256(bytes) !== env.originalHash) throw new Error('Original file fingerprint changed');
    const images = {};
    for (const s of env.signers) {
      if (s.sigPath) images[s.id + ':signature'] = await storage.get(s.sigPath);
      if (s.initPath) images[s.id + ':initials'] = await storage.get(s.initPath);
    }
    const completedAt = nowIso();
    const events = [...env.events, { at: completedAt, text: 'All signers finished. Envelope completed.' }];
    const out = await stampPdf({ bytes, env, images, completedAt, events });
    const finalHash = sha256(out);
    const finalPath = `${env.txId}/${env.docId}/${rid('v')}-signed-${safeName(env.fileName || env.name).replace(/\.pdf$/i, '')}.pdf`;
    await storage.put(finalPath, out, 'application/pdf');
    const by = { name: 'Groundwork e-sign', email: null };
    const names = env.signers.map((s) => s.name).join(', ');
    await mutate(db, 'docs', env.docId, 'esign', (d) => ({
      ...d,
      versions: [...d.versions, { path: finalPath, fileName: signedName(env), size: out.length, type: 'application/pdf', at: completedAt, by, signed: true, envId: env.id, sha256: finalHash }],
      status: 'submitted', submittedAt: completedAt, review: null,
      history: [...d.history, { at: completedAt, by, action: 'signed', note: `by ${names}` }],
    }));
    const done = await mutate(db, 'envelopes', envId, 'esign', (e) => ({ ...e, status: 'completed', completedAt, finalPath, finalHash, events }));
    if (mail) {
      for (const s of done.signers) await sendCompleted(mail, done, s.email, `${origin}/sign/api/${signerToken(secret, done, s)}/download`, false, out).catch(() => {});
      await sendCompleted(mail, done, done.createdBy.email, `${origin}/#tx-${done.txId}`, true, out).catch(() => {});
    }
    return done;
  } catch (e) {
    console.error('finalize failed', e);
    await mutate(db, 'envelopes', envId, 'esign', (x) => (x.status === 'finalizing' && x.finalizingAt === claimedAt ? { ...x, status: 'sent', finalizingAt: null, events: [...x.events, ev('Finishing the signed copy failed; it will retry.')] } : null)).catch(() => {});
    throw new Fail(500, 'Everyone signed, but building the final copy failed. Try again in a minute.');
  }
}

/* =================================================================== */
/* Team side: /api/esign/*                                              */
/* =================================================================== */
export async function handleEsign(req, ctx) {
  const { me, db, storage, mail, json, readBody, secret, origin } = ctx;
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/esign\/?/, '').replace(/\/$/, '');
  if (!storage) return json({ error: 'Document storage isn’t connected.' }, 503);
  const rows = await db.all();
  const access = makeAccess(me, rows, ctx.authUsers || {});
  const find = (kind, id) => rows.find((r) => r.kind === kind && r.id === id)?.data;
  const by = { email: me.email, name: me.name };
  const loadEnv = (id) => { const e = find('envelopes', String(id || '')); if (!e || !access.allowedTx(e.txId)) throw new Fail(404, 'Signing request not found.'); return e; };

  if (req.method === 'GET' && route === 'file') {
    const env = loadEnv(url.searchParams.get('envId'));
    if (env.status !== 'completed') throw new Fail(400, 'Not signed yet.');
    const signed = await storage.downloadUrl(env.finalPath, signedName(env));
    return new Response(null, { status: 302, headers: { Location: signed, 'Cache-Control': 'no-store' } });
  }
  if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
  const { data } = await readBody(req);

  if (route === 'create') {
    const tx = find('transactions', String(data.txId || ''));
    if (!tx || !access.allowedTx(tx.id)) throw new Fail(404, 'Transaction not found.');
    const doc = find('docs', String(data.docId || ''));
    if (!doc || doc.txId !== tx.id) throw new Fail(404, 'Document not found.');
    const vi = Number.isInteger(data.v) ? data.v : doc.versions.length - 1;
    const version = doc.versions[vi];
    if (!version) throw new Fail(404, 'Document not found.');
    if (version.type !== 'application/pdf' && !/\.pdf$/i.test(version.fileName)) throw new Fail(400, 'Only PDFs can be sent for signature.');

    // Signers
    const list = Array.isArray(data.signers) ? data.signers : [];
    if (!list.length) throw new Fail(400, 'Add at least one signer.');
    if (list.length > MAX_SIGNERS) throw new Fail(400, `Up to ${MAX_SIGNERS} signers per request.`);
    const idMap = new Map();
    const signers = list.map((x) => {
      const s = { id: rid('s', 4), name: str(x.name, 120), email: str(x.email, 200).toLowerCase(), role: str(x.role, 60), nonce: randomBytes(16).toString('hex'), status: 'sent' };
      if (!s.name) throw new Fail(400, 'Every signer needs a name.');
      if (!EMAIL.test(s.email)) throw new Fail(400, `Check the email for ${s.name}.`);
      idMap.set(String(x.id), s.id);
      return s;
    });
    if (new Set(signers.map((s) => s.email)).size !== signers.length) throw new Fail(400, 'Each signer needs their own email address.');

    // Fields
    const flist = Array.isArray(data.fields) ? data.fields : [];
    if (flist.length > MAX_FIELDS) throw new Fail(400, 'Too many fields.');
    const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
    const fields = flist.map((f) => {
      const signerId = idMap.get(String(f.signerId));
      const x = num(f.x), y = num(f.y), w = num(f.w), h = num(f.h), page = f.page;
      if (!signerId || !FIELD_TYPES[f.type] || !Number.isInteger(page) || page < 0 || !(x >= 0 && y >= 0 && w > 0.003 && h > 0.003 && x + w <= 1.001 && y + h <= 1.001)) throw new Fail(400, 'One of the fields is invalid. Remove it and add it again.');
      return { id: rid('f', 4), signerId, type: f.type, page, x, y, w, h, required: f.type === 'checkbox' || f.type === 'text' ? !!f.required : true };
    });
    for (const s of signers) if (!fields.some((f) => f.signerId === s.id && !FIELD_TYPES[f.type].auto)) throw new Fail(400, `Add a signature or other field for ${s.name}.`);

    // Correcting a request that's out: check it can be replaced before creating the new one.
    let old = null;
    if (data.replaces) {
      old = find('envelopes', String(data.replaces));
      if (!old || old.txId !== tx.id || !access.allowedTx(old.txId)) throw new Fail(404, 'The request you’re correcting wasn’t found.');
      if (old.status !== 'sent') throw new Fail(400, 'That request isn’t out for signature anymore, so it can’t be corrected.');
      if (me.role !== 'owner' && old.createdBy.email !== me.email) throw new Fail(403, 'Only the sender or the broker can correct this request.');
    }

    // Check the PDF itself.
    const bytes = await storage.get(version.path);
    let pdf;
    try { pdf = await PDFDocument.load(bytes); } catch (e) { throw new Fail(400, /encrypt/i.test(e.message) ? 'This PDF is locked or password-protected. Open it, print it to a new PDF, upload that as a new version and try again.' : 'This PDF couldn’t be read. Try printing it to a new PDF and uploading that.'); }
    const pages = pdf.getPages();
    for (const f of fields) {
      if (f.page >= pages.length) throw new Fail(400, 'A field is on a page that doesn’t exist.');
      if (pages[f.page].getRotation().angle % 360 !== 0) throw new Fail(400, `Page ${f.page + 1} is rotated. Print the PDF to a new file, upload it, and try again.`);
    }

    const at = nowIso();
    const env = {
      id: rid('env'), txId: tx.id, docId: doc.id, version: vi, name: str(data.name, 140) || doc.name, fileName: version.fileName, message: str(data.message, 1000),
      status: 'sent', createdBy: by, createdAt: at, originalPath: version.path, originalHash: sha256(bytes), pageCount: pages.length,
      signers, fields, values: {}, emailed: !!mail,
      events: [{ at, text: `Created by ${me.name || me.email} from "${version.fileName}"` }, { at, text: `Sent to ${signers.map((s) => `${s.name} <${s.email}>`).join(', ')}` }],
    };
    const links = signers.map((s) => ({ signerId: s.id, url: signUrl(origin, secret, env, s) }));
    if (mail) {
      for (const s of signers) if (await sendInvite(mail, env, s, links.find((l) => l.signerId === s.id).url).catch(() => false)) env.events.push(ev(`Signing link emailed to ${s.email}`));
    }
    await db.upsert([{ kind: 'envelopes', id: env.id, data: env }], me.email);
    const nextDoc = await mutate(db, 'docs', doc.id, me.email, (d) => ({ ...d, history: [...d.history, { at, by, action: 'sent for signature', note: signers.map((s) => s.name).join(', ') }] }));
    let replaced = null;
    if (old) {
      replaced = await mutate(db, 'envelopes', old.id, me.email, (e) => (e.status === 'sent' ? { ...e, status: 'voided', voidedAt: nowIso(), voidReason: 'Replaced by a corrected request', replacedBy: env.id, events: [...e.events, ev(`Voided by ${me.name || me.email}: replaced by a corrected request (${env.id})`)] } : null));
      await mutate(db, 'envelopes', env.id, me.email, (e) => ({ ...e, replaces: old.id, events: [...e.events, ev(`Corrected version of ${old.id}`)] }));
      replaced = publicEnvelope(replaced);
    }
    return json({ envelope: publicEnvelope({ ...env, ...(old ? { replaces: old.id } : {}) }), doc: nextDoc, links, emailed: !!mail, replaced });
  }

  if (route === 'link' || route === 'remind') {
    const env = loadEnv(data.envId);
    if (env.status !== 'sent') throw new Fail(400, 'This request isn’t out for signature.');
    let s = env.signers.find((x) => x.id === data.signerId);
    if (!s || s.status === 'signed') throw new Fail(400, 'That signer has already signed.');
    let next = env;
    if (data.newLink) {
      next = await mutate(db, 'envelopes', env.id, me.email, (e) => { const t = e.signers.find((x) => x.id === s.id); t.nonce = randomBytes(16).toString('hex'); e.events.push(ev(`New signing link issued for ${t.name} by ${me.name || me.email}; the old link stopped working`)); return e; });
      s = next.signers.find((x) => x.id === s.id);
    }
    const link = signUrl(origin, secret, next, s);
    if (route === 'remind') {
      if (!mail) throw new Fail(400, 'Email isn’t set up yet. Copy the link and send it yourself.');
      if (!(await sendInvite(mail, next, s, link))) throw new Fail(502, 'The email didn’t send. Copy the link instead.');
      next = await mutate(db, 'envelopes', env.id, me.email, (e) => ({ ...e, events: [...e.events, ev(`Reminder emailed to ${s.email} by ${me.name || me.email}`)] }));
      return json({ envelope: publicEnvelope(next) });
    }
    return json({ url: link, envelope: publicEnvelope(next) });
  }

  if (route === 'void') {
    const env = loadEnv(data.envId);
    if (me.role !== 'owner' && env.createdBy.email !== me.email) throw new Fail(403, 'Only the sender or the broker can void this.');
    const reason = str(data.reason, 500);
    if (!reason) throw new Fail(400, 'Give a reason for voiding.');
    const next = await mutate(db, 'envelopes', env.id, me.email, (e) => {
      if (e.status !== 'sent') throw new Fail(400, 'Only requests that are out for signature can be voided.');
      return { ...e, status: 'voided', voidedAt: nowIso(), voidReason: reason, events: [...e.events, ev(`Voided by ${me.name || me.email}: ${reason}`)] };
    });
    return json({ envelope: publicEnvelope(next) });
  }

  if (route === 'finalize') {
    const env = loadEnv(data.envId);
    const next = await maybeFinalize(ctx, env.id);
    const doc = (await db.get('docs', next.docId))?.data;
    return json({ envelope: publicEnvelope(next), doc });
  }

  if (route === 'verify') {
    const hash = str(data.hash, 64).toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(hash)) throw new Fail(400, 'Bad fingerprint.');
    const env = rows.filter((r) => r.kind === 'envelopes').map((r) => r.data).find((e) => e.finalHash === hash || e.originalHash === hash);
    if (!env) return json({ match: null });
    if (!access.allowedTx(env.txId)) return json({ match: null });
    const tx = find('transactions', env.txId);
    return json({ match: { which: env.finalHash === hash ? 'final' : 'original', envId: env.id, name: env.name, txId: env.txId, txName: tx?.name, completedAt: env.completedAt || null, signers: env.signers.map((s) => ({ name: s.name, signedAt: s.signedAt || null })) } });
  }

  return json({ error: 'Not found.' }, 404);
}

/* =================================================================== */
/* Signer side: /sign/<token> and /sign/api/<token>/<action>            */
/* =================================================================== */
const PNG = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/;
function pngBytes(dataUrl) {
  const m = PNG.exec(String(dataUrl || ''));
  if (!m || m[1].length > 600000) return null;
  const b = Buffer.from(m[1], 'base64');
  return b.length > 24 && b.readUInt32BE(0) === 0x89504e47 ? b : null;
}

export async function handleSign(req, ctx, token, action) {
  const { db, storage, mail, json, readBody, secret, origin } = ctx;
  const t = parseToken(token);
  const gone = () => json({ error: 'This signing link isn’t valid anymore. Ask the sender for a new one.' }, 404);
  if (!t) return gone();
  const row = await db.get('envelopes', t.envId);
  const env0 = row?.data;
  const s0 = env0?.signers.find((x) => x.id === t.signerId);
  if (!s0 || !sameMac(t.sig, mac(secret, env0.id, s0.id, s0.nonce))) return gone();
  const ip = clientIp(req), ua = device(req);

  // Download the finished copy.
  if (action === 'download' && req.method === 'GET') {
    if (env0.status !== 'completed') return json({ error: 'Not everyone has signed yet.' }, 400);
    const u = await storage.downloadUrl(env0.finalPath, signedName(env0), 120);
    return new Response(null, { status: 302, headers: { Location: u, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  }

  // What the signer sees.
  if (action === 'info' && req.method === 'GET') {
    let env = env0;
    if (env.status === 'sent' && s0.status !== 'signed') {
      env = await mutate(db, 'envelopes', env.id, 'signer', (e) => {
        const s = e.signers.find((x) => x.id === s0.id);
        const recent = s.lastViewAt && Date.now() - new Date(s.lastViewAt) < 30 * 60000;
        s.lastViewAt = nowIso();
        if (!s.viewedAt) { s.viewedAt = s.lastViewAt; s.status = 'viewed'; }
        if (!recent) e.events.push(ev(`Opened by ${s.name}`, { ip }));
        return e;
      });
    }
    const s = env.signers.find((x) => x.id === s0.id);
    const base = { status: env.status, name: env.name, sender: env.createdBy, signer: { name: s.name, email: s.email, status: s.status } };
    if (env.status === 'voided') return json({ ...base, voidReason: env.voidReason });
    if (env.status === 'declined' || env.status === 'completed' || s.status === 'signed') return json({ ...base, others: env.signers.filter((x) => x.id !== s.id).map((x) => ({ name: x.name, status: x.status })) });
    return json({
      ...base, message: env.message, consented: !!s.consentAt,
      fields: env.fields.filter((f) => f.signerId === s.id).map(({ signerId, ...f }) => f),
      others: env.signers.filter((x) => x.id !== s.id).map((x) => ({ name: x.name, role: x.role, status: x.status })),
      pdfUrl: await storage.downloadUrl(env.originalPath, null, 900),
      today: azDate(nowIso()),
    });
  }

  if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
  const { data } = await readBody(req);
  const open = (e, s) => { if (e.status !== 'sent') throw new Fail(400, 'This request is no longer open for signing.'); if (s.status === 'signed' || s.status === 'declined') throw new Fail(400, 'You already finished this request.'); };

  if (action === 'consent') {
    if (data.agree !== true) throw new Fail(400, 'Check the box to agree first.');
    await mutate(db, 'envelopes', env0.id, 'signer', (e) => {
      const s = e.signers.find((x) => x.id === s0.id); open(e, s);
      if (s.consentAt) return null;
      s.consentAt = nowIso(); s.ip = ip; s.ua = ua;
      e.events.push(ev(`${s.name} agreed to use electronic records and signatures`, { ip }));
      return e;
    });
    return json({ ok: true });
  }

  if (action === 'decline') {
    const reason = str(data.reason, 500);
    if (!reason) throw new Fail(400, 'Tell the sender why you’re declining.');
    const env = await mutate(db, 'envelopes', env0.id, 'signer', (e) => {
      const s = e.signers.find((x) => x.id === s0.id); open(e, s);
      s.status = 'declined'; s.declinedAt = nowIso(); s.declineReason = reason; s.ip = ip; s.ua = ua;
      e.status = 'declined';
      e.events.push(ev(`Declined by ${s.name}: ${reason}`, { ip }));
      return e;
    });
    if (mail) {
      const c = { heading: `${s0.name} declined to sign`, lines: [`Document: ${env.name}`, `Reason: ${reason}`], button: 'Open in Groundwork', url: `${origin}/#tx-${env.txId}`, footer: 'You can fix the document and send a new signing request from the transaction file.' };
      await mail.send({ to: env.createdBy.email, subject: `Declined: ${env.name}`, html: emailHtml(c), text: emailText(c) }).catch(() => {});
    }
    return json({ ok: true });
  }

  if (action === 'finish') {
    if (!s0.consentAt) throw new Fail(400, 'Agree to sign electronically first.');
    open(env0, s0);
    const mine = env0.fields.filter((f) => f.signerId === s0.id);
    const vals = data.values && typeof data.values === 'object' ? data.values : {};
    const needSig = mine.some((f) => f.type === 'signature'), needInit = mine.some((f) => f.type === 'initials');
    const sig = needSig ? pngBytes(data.signature) : null, init = needInit ? pngBytes(data.initials) : null;
    if (needSig && !sig) throw new Fail(400, 'Adopt your signature first.');
    if (needInit && !init) throw new Fail(400, 'Adopt your initials first.');
    const signedAt = nowIso();
    const values = {};
    for (const f of mine) {
      const v = vals[f.id];
      if (f.type === 'date') values[f.id] = azDate(signedAt);
      else if (f.type === 'name') values[f.id] = s0.name;
      else if (f.type === 'checkbox') { if (f.required && v !== true) throw new Fail(400, 'Check every required box.'); values[f.id] = v === true; }
      else if (f.type === 'text') { const x = str(v, 300); if (f.required && !x) throw new Fail(400, 'Fill in every required field.'); if (x) values[f.id] = x; }
      else if ((f.type === 'signature' || f.type === 'initials') && v !== true) throw new Fail(400, 'Sign every signature and initials field.');
    }
    const dir = `${env0.txId}/esign/${env0.id}/${s0.id}-${randomBytes(4).toString('hex')}`;
    const sigPath = sig ? await storage.put(dir + '-signature.png', sig, 'image/png') : null;
    const initPath = init ? await storage.put(dir + '-initials.png', init, 'image/png') : null;
    const env = await mutate(db, 'envelopes', env0.id, 'signer', (e) => {
      const s = e.signers.find((x) => x.id === s0.id); open(e, s);
      Object.assign(s, { status: 'signed', signedAt, ip, ua, sigPath, initPath, sigSha256: sig ? sha256(sig) : null });
      e.values = { ...e.values, ...values };
      e.events.push(ev(`Signed by ${s.name}${sig ? ' (signature fingerprint ' + sha256(sig).slice(0, 16) + '…)' : ''}`, { ip }));
      return e;
    });
    let status = env.status;
    if (env.signers.every((x) => x.status === 'signed')) status = (await maybeFinalize(ctx, env.id).catch(() => ({ status: 'sent' }))).status;
    return json({ ok: true, status });
  }

  return json({ error: 'Not found.' }, 404);
}
