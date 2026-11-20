// Groundwork e-sign.
//  - /api/esign/*  (signed-in team): create a signing request, get links, remind, void, verify, download.
//  - /sign/*       (public, by link): the signer's view, consent, finish, decline, download.
// Signing links are HMAC tokens tied to one signer; rotating the signer's nonce kills old links.
// Every step is stamped here on the server with time, IP and device, and the finished PDF
// gets a Certificate of Completion plus a SHA-256 fingerprint stored with the envelope.
import { createHmac, createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { makeAccess } from './access.mjs';
import { safeName } from './storage.mjs';
import { stampPdf, certificatePdf, azDate } from './esign-pdf.mjs';
import { emailHtml, emailText } from './mail.mjs';
import { FIELD_TYPES, MAX_SIGNERS, MAX_FIELDS } from '../../src/esigndata.js';
import { TX_TYPES } from '../../src/txdata.js';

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
// The link inside the signing email: same link plus a key that only our emails carry.
const emailKey = (secret, envId, sid, nonce) => createHmac('sha256', 'emailed|' + secret).update(`${envId}|${sid}|${nonce}`).digest('base64url').slice(0, 32);
export const emailSignUrl = (origin, secret, env, s) => `${signUrl(origin, secret, env, s)}?via=${emailKey(secret, env.id, s.id, s.nonce)}`;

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
const act0 = (contactId, body) => ({ id: 'a' + Date.now().toString(36) + randomBytes(3).toString('hex'), contactId, type: 'deal', body, at: nowIso(), by: null });
// Each user's own folder for PDFs uploaded to sign (before a request exists).
export const draftDir = (email) => 'esign/drafts/' + createHash('sha256').update(String(email).toLowerCase()).digest('hex').slice(0, 16) + '/';

/* ---------- emails ---------- */
async function sendInvite(mail, env, s, url) {
  const c = { heading: `${env.createdBy.name || 'Your agent'} sent you a document to sign`, lines: [`Document: ${env.name}`, ...(env.message ? [env.message] : []), 'Click below to review and sign. It only takes a minute and works on your phone.'], button: 'Review and sign', url, footer: `This link is just for you (${s.email}) — please don't forward it. Questions? Reply to this email to reach ${env.createdBy.name || 'your agent'}.` };
  return mail.send({ to: s.email, subject: env.subject || `Please sign: ${env.name}`, html: emailHtml(c), text: emailText(c), replyTo: env.createdBy.email });
}
// Signing order: signers go in groups by their order number; only the lowest unsigned group can sign.
export const turnOf = (env) => Math.min(...env.signers.filter((s) => s.status !== 'signed').map((s) => s.order || 1));
// Moves the next group up once everyone before them has signed. Returns the signers who were just released.
function release(e) {
  if (e.status !== 'sent' || e.signers.every((s) => s.status === 'signed')) return [];
  const t = turnOf(e);
  const out = [];
  for (const s of e.signers) if (s.status === 'queued' && (s.order || 1) <= t) { s.status = 'sent'; s.sentAt = nowIso(); out.push(s.id); }
  return out;
}
// Email attachments: Resend allows 40 MB per email after encoding, so attach files up to 25 MB.
const ATTACH_MAX = 25 * 1024 * 1024;
// Signed copies keep the original file name with "signed" added: contract.pdf -> contract - signed.pdf
export const signedName = (env) => `${String(env.fileName || env.name || 'document').replace(/\.pdf$/i, '')} - signed.pdf`.replace(/[\\/:*?"<>|]+/g, '');
// The certificate is its own file: contract.pdf -> contract - Certificate of Completion.pdf
export const certName = (env) => `${String(env.fileName || env.name || 'document').replace(/\.pdf$/i, '')} - Certificate of Completion.pdf`.replace(/[\\/:*?"<>|]+/g, '');
const pdfName = signedName;
const ATTACHED_LINE = 'The signed copy and its Certificate of Completion are attached as separate files.';
async function sendCompleted(mail, env, to, url, isSender, pdf, cert) {
  const attached = pdf && pdf.length + (cert?.length || 0) <= ATTACH_MAX;
  const c = {
    heading: 'Everyone has signed',
    lines: [`${env.name} is complete.`, attached ? (cert ? ATTACHED_LINE : 'The signed copy is attached to this email.') : '', isSender ? 'It has also been added to the transaction file and is waiting on broker review.' : url ? 'Keep it for your records. You can also download it any time with the button below.' : attached ? 'You’re receiving a copy for your records.' : `The file is too large to attach. Reply to this email to ask ${env.createdBy.name || 'the sender'} for a copy.`].filter(Boolean),
    button: isSender ? 'Open in Groundwork' : 'Download signed copy', url,
    footer: 'The Certificate of Completion shows when and how each person signed.',
  };
  const msg = { to, subject: `Completed: ${env.name}`, html: emailHtml(c), text: emailText(c), replyTo: isSender ? undefined : env.createdBy.email };
  const files = [{ filename: pdfName(env), content: Buffer.from(pdf || []).toString('base64') }, ...(cert ? [{ filename: certName(env), content: Buffer.from(cert).toString('base64') }] : [])];
  if (attached && (await mail.send({ ...msg, attachments: files }))) return true;
  // If the attachments were refused, still send the email with the download button.
  if (attached) { const line = cert ? ATTACHED_LINE : 'The signed copy is attached to this email.'; msg.html = msg.html.replace(line, ''); msg.text = msg.text.replace(line + '\n', ''); }
  return mail.send(msg);
}

/* ---------- filing a signed copy into a transaction ---------- */
// Adds the signed PDF to a checklist item (or "Other documents") as a new version waiting on review.
export async function fileSigned(db, env, txId, item, who = 'esign') {
  const tx = (await db.get('transactions', txId))?.data;
  if (!tx) throw new Fail(404, 'Transaction not found.');
  const def = TX_TYPES[tx.type]?.items.find((i) => i.key === item);
  if (item !== 'other' && !def) throw new Fail(400, 'Pick a checklist item for this transaction.');
  const at = env.completedAt || nowIso();
  const by = { name: 'Groundwork e-sign', email: null };
  const version = { path: env.finalPath, fileName: signedName(env), size: env.finalSize || null, type: 'application/pdf', at, by, signed: true, envId: env.id, sha256: env.finalHash, ...(env.cert ? { cert: env.cert } : {}) };
  const hist = { at, by, action: 'signed', note: `by ${env.signers.map((x) => x.name).join(', ')}` };
  const rows = await db.all();
  const existing = item === 'other' ? null : rows.find((x) => x.kind === 'docs' && x.data.txId === txId && x.data.item === item)?.data;
  let doc;
  if (existing) {
    doc = await mutate(db, 'docs', existing.id, who, (d) => (d.versions.some((v) => v.envId === env.id) ? null : { ...d, versions: [...d.versions, { ...version, prevStatus: d.status, prevReview: d.review || null, prevSubmittedAt: d.submittedAt || null }], status: 'submitted', submittedAt: at, review: null, history: [...d.history, hist] }));
  } else {
    doc = { id: rid('doc'), txId, item, name: item === 'other' ? env.name : def.name, status: 'submitted', submittedAt: at, review: null, versions: [version], history: [hist] };
    await db.upsert([{ kind: 'docs', id: doc.id, data: doc }], who);
  }
  return doc;
}

/* ---------- finishing: stamp the PDF and file it ---------- */
export async function maybeFinalize({ db, storage, mail, origin, secret, hooks }, envId) {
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
    const finalPath = `${env.txId && env.docId ? env.txId + '/' + env.docId : 'esign/' + env.id}/${rid('v')}-signed-${safeName(env.fileName || env.name).replace(/\.pdf$/i, '')}.pdf`;
    await storage.put(finalPath, out, 'application/pdf');
    const by = { name: 'Groundwork e-sign', email: null };
    const names = env.signers.map((s) => s.name).join(', ');
    let filed = null;
    // 1) Split a multi-document request back into its documents.
    const pieces = [];
    if (env.parts?.length) {
      const signedPdf = await PDFDocument.load(out);
      for (const p of env.parts) {
        const one = await PDFDocument.create();
        const copied = await one.copyPages(signedPdf, [...Array(p.count).keys()].map((k) => p.start + k));
        copied.forEach((pg) => one.addPage(pg));
        const b = await one.save();
        const pe = { ...env, name: p.name, fileName: p.fileName, completedAt, finalPath: `${p.txId && p.docId ? p.txId + '/' + p.docId : 'esign/' + env.id}/${rid('v')}-signed-${safeName(p.fileName).replace(/\.pdf$/i, '')}.pdf`, finalHash: sha256(b), finalSize: b.length };
        await storage.put(pe.finalPath, b, 'application/pdf');
        pieces.push({ p, pe, b });
      }
    }
    // 2) The Certificate of Completion, as its own file, listing the signed files it covers.
    const certBytes = await certificatePdf({ env, images, completedAt, events, pageCount: env.pageCount || (await PDFDocument.load(out)).getPageCount(),
      files: pieces.length ? [...pieces.map(({ pe }) => ({ name: signedName(pe), sha256: pe.finalHash })), { name: 'all documents in one file', sha256: finalHash }] : [{ name: signedName(env), sha256: finalHash }] });
    const certFile = { path: finalPath.replace(/\/[^/]+$/, `/${rid('v')}-certificate-${safeName(env.fileName || env.name).replace(/\.pdf$/i, '')}.pdf`), fileName: certName(env), size: certBytes.length, sha256: sha256(certBytes) };
    await storage.put(certFile.path, certBytes, 'application/pdf');
    // 3) File the signed copies into their transactions, each linked to the certificate.
    const partFiles = [];
    if (pieces.length) {
      for (const [i, { p, pe, b }] of pieces.entries()) {
        let f = null;
        if (p.docId) {
          f = await mutate(db, 'docs', p.docId, 'esign', (d) => ({
            ...d,
            versions: [...d.versions, { path: pe.finalPath, fileName: signedName(pe), size: b.length, type: 'application/pdf', at: completedAt, by, signed: true, envId: env.id, sha256: pe.finalHash, cert: certFile, prevStatus: d.status, prevReview: d.review || null, prevSubmittedAt: d.submittedAt || null }],
            status: 'submitted', submittedAt: completedAt, review: null,
            history: [...d.history, { at: completedAt, by, action: 'signed', note: `by ${names}` }],
          })).catch((e) => { console.error('filing part failed', e); return null; });
        } else if (p.fileTo?.txId) f = await fileSigned(db, { ...pe, cert: certFile }, p.fileTo.txId, p.fileTo.item || 'other').catch((e) => { console.error('filing part failed', e); return null; });
        partFiles.push({ i, path: pe.finalPath, fileName: signedName(pe), size: b.length, sha256: pe.finalHash, txId: f?.txId || null, docId: f?.id || null });
      }
      const first = partFiles.find((x) => x.docId);
      // Counts as filed only when every document landed in a transaction.
      if (first && partFiles.every((x) => x.docId)) filed = { txId: first.txId, id: first.docId };
    } else if (env.docId) {
      await mutate(db, 'docs', env.docId, 'esign', (d) => ({
        ...d,
        versions: [...d.versions, { path: finalPath, fileName: signedName(env), size: out.length, type: 'application/pdf', at: completedAt, by, signed: true, envId: env.id, sha256: finalHash, cert: certFile, prevStatus: d.status, prevReview: d.review || null, prevSubmittedAt: d.submittedAt || null }],
        status: 'submitted', submittedAt: completedAt, review: null,
        history: [...d.history, { at: completedAt, by, action: 'signed', note: `by ${names}` }],
      }));
    } else if (env.fileTo?.txId) {
      // Signed from the Signatures tab: drop it into the checklist item picked when it was sent.
      filed = await fileSigned(db, { ...env, completedAt, finalPath, finalHash, finalSize: out.length, cert: certFile }, env.fileTo.txId, env.fileTo.item || 'other').catch((e) => { console.error('filing failed', e); return null; });
    }
    const done = await mutate(db, 'envelopes', envId, 'esign', (e) => ({ ...e, status: 'completed', completedAt, finalPath, finalHash, finalSize: out.length, cert: certFile, events, ...(partFiles.length ? { parts: e.parts.map((p, i) => ({ ...p, signed: partFiles[i] })) } : {}), ...(filed ? { txId: filed.txId, docId: filed.id, filedAt: completedAt } : {}) }));
    if (done.contactId) {
      const note = act0(done.contactId, `Signed by everyone: ${done.name}`);
      await db.upsert([{ kind: 'activities', id: note.id, data: note }], 'esign').catch(() => {});
    }
    if (mail) {
      for (const s of done.signers) await sendCompleted(mail, done, s.email, `${origin}/sign/api/${signerToken(secret, done, s)}/download`, false, out, certBytes).catch(() => {});
      // People who only receive a copy get the signed PDF attached (no download link; it's their copy).
      for (const c of done.ccs || []) await sendCompleted(mail, done, c.email, null, false, out, certBytes).catch(() => {});
      await sendCompleted(mail, done, done.createdBy.email, done.txId ? `${origin}/#tx-${done.txId}` : `${origin}/#signatures-${done.id}`, true, out, certBytes).catch(() => {});
    }
    if (hooks) await hooks('signing.completed', { id: done.id, name: done.name, completedAt: done.completedAt, transactionId: done.txId || null, contactId: done.contactId || null, sender: { name: done.createdBy.name, email: done.createdBy.email }, signers: done.signers.map((s) => ({ name: s.name, email: s.email, role: s.role || null, signedAt: s.signedAt || null })) }).catch(() => {});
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
  const loadEnv = (id) => { const e = find('envelopes', String(id || '')); if (!e || !access.canSee({ kind: 'envelopes', data: e })) throw new Fail(404, 'Signing request not found.'); return e; };

  if (req.method === 'GET' && route === 'file') {
    const env = loadEnv(url.searchParams.get('envId'));
    if (url.searchParams.get('which') === 'original') {
      const u = await storage.downloadUrl(env.originalPath, env.fileName || env.name + '.pdf');
      return new Response(null, { status: 302, headers: { Location: u, 'Cache-Control': 'no-store' } });
    }
    if (env.status !== 'completed') throw new Fail(400, 'Not signed yet.');
    if (url.searchParams.get('which') === 'certificate') {
      if (!env.cert) throw new Fail(404, 'This signed copy has the certificate on its last pages.');
      return new Response(null, { status: 302, headers: { Location: await storage.downloadUrl(env.cert.path, env.cert.fileName), 'Cache-Control': 'no-store' } });
    }
    const part = url.searchParams.get('part');
    if (part !== null && env.parts?.[Number(part)]?.signed) {
      const p = env.parts[Number(part)].signed;
      return new Response(null, { status: 302, headers: { Location: await storage.downloadUrl(p.path, p.fileName), 'Cache-Control': 'no-store' } });
    }
    const signed = await storage.downloadUrl(env.finalPath, signedName(env));
    return new Response(null, { status: 302, headers: { Location: signed, 'Cache-Control': 'no-store' } });
  }
  if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
  const { data } = await readBody(req);

  // A PDF uploaded straight to the Signatures tab goes to the sender's own drafts folder first.
  if (route === 'upload') {
    const fileName = str(data.fileName, 200);
    if (!/\.pdf$/i.test(fileName) && data.type !== 'application/pdf') throw new Fail(400, 'Only PDFs can be sent for signature.');
    if (!(Number(data.size) > 0 && Number(data.size) <= 50 * 1024 * 1024)) throw new Fail(400, 'PDFs up to 50 MB.');
    const path = draftDir(me.email) + rid('d') + '-' + safeName(fileName).replace(/\.pdf$/i, '') + '.pdf';
    return json({ path, uploadUrl: await storage.uploadUrl(path) });
  }

  if (route === 'create') {
    // Where the PDF comes from: a transaction document, an uploaded draft, or an earlier request.
    let tx = data.txId ? find('transactions', String(data.txId)) : null;
    if (data.txId && (!tx || !access.allowedTx(tx.id))) throw new Fail(404, 'Transaction not found.');
    const checkFileTo = (ftIn) => {
      if (!ftIn?.txId) return null;
      const ft = find('transactions', String(ftIn.txId));
      if (!ft || !access.allowedTx(ft.id)) throw new Fail(404, 'Transaction not found.');
      const item = String(ftIn.item || 'other');
      if (item !== 'other' && !TX_TYPES[ft.type]?.items.some((i) => i.key === item)) throw new Fail(400, 'Pick a checklist item for that transaction.');
      return { txId: ft.id, item };
    };
    // Several documents in one request: each part is a transaction document or an uploaded PDF.
    let parts = null;
    if (Array.isArray(data.parts) && data.parts.length > 1) {
      if (data.parts.length > 20) throw new Fail(400, 'Up to 20 documents per request.');
      parts = data.parts.map((p) => {
        if (p.docId) {
          const d = find('docs', String(p.docId));
          if (!d || !access.allowedTx(d.txId)) throw new Fail(404, 'Document not found.');
          const v = Number.isInteger(p.v) ? p.v : d.versions.length - 1;
          const ver = d.versions[v];
          if (!ver) throw new Fail(404, 'Document not found.');
          if (ver.type !== 'application/pdf' && !/\.pdf$/i.test(ver.fileName)) throw new Fail(400, `${d.name} isn’t a PDF.`);
          return { path: ver.path, fileName: ver.fileName, name: d.name, docId: d.id, txId: d.txId, version: v };
        }
        const path = String(p.draftPath || '');
        if (!path.startsWith(draftDir(me.email)) || path.includes('..')) throw new Fail(400, 'Upload the PDF again.');
        const fileName = str(p.fileName, 200) || path.split('/').pop().replace(/^d[0-9a-f]+-/, '');
        return { path, fileName, name: fileName.replace(/\.pdf$/i, ''), fileTo: checkFileTo(p.fileTo || data.fileTo) };
      });
    } else if (data.fromEnv && find('envelopes', String(data.fromEnv))?.parts) {
      parts = 'from'; // a corrected multi-document request reuses the combined original
    }
    let doc = null, vi = null, src;
    if (parts && parts !== 'from') {
      src = { path: null, fileName: (str(data.name, 140) || parts[0].name) + '.pdf', label: str(data.name, 140) || parts[0].name };
    } else if (data.docId) {
      doc = find('docs', String(data.docId));
      if (!doc || !tx || doc.txId !== tx.id) throw new Fail(404, 'Document not found.');
      vi = Number.isInteger(data.v) ? data.v : doc.versions.length - 1;
      const version = doc.versions[vi];
      if (!version) throw new Fail(404, 'Document not found.');
      if (version.type !== 'application/pdf' && !/\.pdf$/i.test(version.fileName)) throw new Fail(400, 'Only PDFs can be sent for signature.');
      src = { path: version.path, fileName: version.fileName, label: doc.name };
    } else if (data.draftPath) {
      const path = String(data.draftPath);
      if (!path.startsWith(draftDir(me.email)) || path.includes('..')) throw new Fail(400, 'Upload the PDF again.');
      const fileName = str(data.fileName, 200) || path.split('/').pop().replace(/^d[0-9a-f]+-/, '');
      src = { path, fileName, label: fileName.replace(/\.pdf$/i, '') };
    } else if (data.fromEnv) {
      const prev = loadEnv(data.fromEnv);
      src = { path: prev.originalPath, fileName: prev.fileName, label: prev.name };
      if (parts === 'from') parts = prev.parts.map((p) => ({ ...p }));
    } else throw new Fail(400, 'Pick a PDF to send.');
    const contact = data.contactId ? find('contacts', String(data.contactId)) : (tx?.contactId ? find('contacts', tx.contactId) : null);
    if (data.contactId && (!contact || !access.allowedContact(contact.id))) throw new Fail(404, 'Client not found.');
    // Where the signed copy goes when everyone's done (for PDFs that aren't already in a checklist).
    let fileTo = null;
    if (!doc && !parts && data.fileTo?.txId) {
      fileTo = checkFileTo(data.fileTo);
      tx = tx || find('transactions', fileTo.txId);
    }
    if (parts && !tx) { const t0 = parts.find((p) => p.txId || p.fileTo?.txId); if (t0) tx = find('transactions', t0.txId || t0.fileTo.txId); }

    // Signers
    const list = Array.isArray(data.signers) ? data.signers : [];
    if (!list.length) throw new Fail(400, 'Add at least one signer.');
    if (list.length > MAX_SIGNERS) throw new Fail(400, `Up to ${MAX_SIGNERS} signers per request.`);
    const idMap = new Map();
    const ordered = data.ordered === true;
    const signers = list.map((x) => {
      const order = ordered ? Math.min(Math.max(parseInt(x.order, 10) || 1, 1), MAX_SIGNERS) : 1;
      const s = { id: rid('s', 4), name: str(x.name, 120), email: str(x.email, 200).toLowerCase(), role: str(x.role, 60), order, nonce: randomBytes(16).toString('hex'), status: 'sent' };
      if (!s.name) throw new Fail(400, 'Every signer needs a name.');
      if (!EMAIL.test(s.email)) throw new Fail(400, `Check the email for ${s.name}.`);
      idMap.set(String(x.id), s.id);
      return s;
    });
    if (new Set(signers.map((s) => s.email)).size !== signers.length) throw new Fail(400, 'Each signer needs their own email address.');
    // Later groups wait until everyone before them has signed.
    const first = Math.min(...signers.map((s) => s.order));
    for (const s of signers) if (s.order > first) s.status = 'queued';
    // People who get a copy of the signed document but don't sign.
    const ccs = (Array.isArray(data.ccs) ? data.ccs : []).slice(0, MAX_SIGNERS).map((x) => ({ name: str(x.name, 120), email: str(x.email, 200).toLowerCase() })).filter((x) => x.email);
    for (const c of ccs) if (!EMAIL.test(c.email)) throw new Fail(400, `Check the email for ${c.name || c.email}.`);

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
      if (!old || !access.canSee({ kind: 'envelopes', data: old })) throw new Fail(404, 'The request you’re correcting wasn’t found.');
      if (old.status !== 'sent') throw new Fail(400, 'That request isn’t out for signature anymore, so it can’t be corrected.');
      if (me.role !== 'owner' && old.createdBy.email !== me.email) throw new Fail(403, 'Only the sender or the broker can correct this request.');
    }

    // Check the PDF itself. Several documents are combined into one, in order.
    const readPdf = async (path, label) => {
      try { return await PDFDocument.load(await storage.get(path)); } catch (e) { throw new Fail(400, (label ? label + ': ' : '') + (/encrypt/i.test(e.message) ? 'This PDF is locked or password-protected. Open it, print it to a new PDF, upload that as a new version and try again.' : 'This PDF couldn’t be read. Try printing it to a new PDF and uploading that.')); }
    };
    const envId = rid('env');
    let bytes, pdf;
    if (parts && !src.path) {
      pdf = await PDFDocument.create();
      let at0 = 0;
      for (const p of parts) {
        const one = await readPdf(p.path, p.name);
        const copied = await pdf.copyPages(one, one.getPageIndices());
        copied.forEach((pg) => pdf.addPage(pg));
        Object.assign(p, { start: at0, count: copied.length }); at0 += copied.length;
      }
      bytes = await pdf.save();
      src.path = `esign/${envId}/original-${safeName(src.label)}.pdf`;
      await storage.put(src.path, bytes, 'application/pdf');
    } else {
      bytes = await storage.get(src.path);
      pdf = await readPdf(src.path);
    }
    const pages = pdf.getPages();
    for (const f of fields) {
      if (f.page >= pages.length) throw new Fail(400, 'A field is on a page that doesn’t exist.');
      if (pages[f.page].getRotation().angle % 360 !== 0) throw new Fail(400, `Page ${f.page + 1} is rotated. Print the PDF to a new file, upload it, and try again.`);
    }

    const at = nowIso();
    const env = {
      id: envId, ...(parts ? { parts: parts.map(({ path, ...p }) => ({ ...p, sourcePath: path })) } : {}), txId: doc ? tx.id : fileTo?.txId || tx?.id || null, docId: doc?.id || null, version: vi, contactId: contact?.id || null, fileTo,
      name: str(data.name, 140) || src.label, fileName: src.fileName, message: str(data.message, 1000), subject: str(data.subject, 200) || null, ordered, ccs,
      status: 'sent', createdBy: by, createdAt: at, originalPath: src.path, originalHash: sha256(bytes), pageCount: pages.length,
      signers, fields, values: {}, emailed: !!mail,
      events: [{ at, text: parts ? `Created by ${me.name || me.email} from ${parts.length} documents: ${parts.map((p) => `"${p.fileName}"`).join(', ')}` : `Created by ${me.name || me.email} from "${src.fileName}"` }, { at, text: `Sent to ${signers.filter((s) => s.status === 'sent').map((s) => `${s.name} <${s.email}>`).join(', ')}` },
        ...(signers.some((s) => s.status === 'queued') ? [{ at, text: `Signing order on. Waiting their turn: ${signers.filter((s) => s.status === 'queued').map((s) => `${s.name} (${s.order})`).join(', ')}` }] : []),
        ...(ccs.length ? [{ at, text: `Copy of the signed document will go to ${ccs.map((c) => c.email).join(', ')}` }] : [])],
    };
    const links = signers.map((s) => ({ signerId: s.id, url: signUrl(origin, secret, env, s) }));
    if (mail) {
      for (const s of signers.filter((x) => x.status === 'sent')) if (await sendInvite(mail, env, s, emailSignUrl(origin, secret, env, s)).catch(() => false)) env.events.push(ev(`Signing link emailed to ${s.email}`));
    }
    await db.upsert([{ kind: 'envelopes', id: env.id, data: env }], me.email);
    const nextDoc = doc ? await mutate(db, 'docs', doc.id, me.email, (d) => ({ ...d, history: [...d.history, { at, by, action: 'sent for signature', note: signers.map((s) => s.name).join(', ') }] })) : null;
    const partDocs = [];
    if (parts && data.fromEnv === undefined) for (const p of parts.filter((x) => x.docId)) partDocs.push(await mutate(db, 'docs', p.docId, me.email, (d) => ({ ...d, history: [...d.history, { at, by, action: 'sent for signature', note: signers.map((s) => s.name).join(', ') }] })).catch(() => null));
    let replaced = null;
    if (old) {
      replaced = await mutate(db, 'envelopes', old.id, me.email, (e) => (e.status === 'sent' ? { ...e, status: 'voided', voidedAt: nowIso(), voidReason: 'Replaced by a corrected request', replacedBy: env.id, events: [...e.events, ev(`Voided by ${me.name || me.email}: replaced by a corrected request (${env.id})`)] } : null));
      await mutate(db, 'envelopes', env.id, me.email, (e) => ({ ...e, replaces: old.id, events: [...e.events, ev(`Corrected version of ${old.id}`)] }));
      replaced = publicEnvelope(replaced);
    }
    return json({ envelope: publicEnvelope({ ...env, ...(old ? { replaces: old.id } : {}) }), doc: nextDoc, docs: partDocs.filter(Boolean), links, emailed: !!mail, replaced });
  }

  if (route === 'link' || route === 'remind') {
    const env = loadEnv(data.envId);
    if (env.status !== 'sent') throw new Fail(400, 'This request isn’t out for signature.');
    let s = env.signers.find((x) => x.id === data.signerId);
    if (!s || s.status === 'signed') throw new Fail(400, 'That signer has already signed.');
    if (route === 'remind' && s.status === 'queued') throw new Fail(400, `It isn’t ${s.name}’s turn yet. They’ll be emailed automatically when it is.`);
    let next = env;
    if (data.newLink) {
      next = await mutate(db, 'envelopes', env.id, me.email, (e) => { const t = e.signers.find((x) => x.id === s.id); t.nonce = randomBytes(16).toString('hex'); e.events.push(ev(`New signing link issued for ${t.name} by ${me.name || me.email}; the old link stopped working`)); return e; });
      s = next.signers.find((x) => x.id === s.id);
    }
    const link = signUrl(origin, secret, next, s);
    if (route === 'remind') {
      if (!mail) throw new Fail(400, 'Email isn’t set up yet. Copy the link and send it yourself.');
      if (!(await sendInvite(mail, next, s, emailSignUrl(origin, secret, next, s)))) throw new Fail(502, 'The email didn’t send. Copy the link instead.');
      next = await mutate(db, 'envelopes', env.id, me.email, (e) => ({ ...e, events: [...e.events, ev(`Reminder emailed to ${s.email} by ${me.name || me.email}`)] }));
      return json({ envelope: publicEnvelope(next) });
    }
    // With email set up, links only travel by email; you can open your own.
    if (mail && s.email !== String(me.email).toLowerCase()) {
      if (data.newLink && (await sendInvite(mail, next, s, emailSignUrl(origin, secret, next, s)).catch(() => false))) next = await mutate(db, 'envelopes', env.id, me.email, (e) => ({ ...e, events: [...e.events, ev(`New signing link emailed to ${s.email}`)] }));
      return json({ envelope: publicEnvelope(next), emailedOnly: true });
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

  // File a completed request's signed copy into a transaction afterwards.
  if (route === 'file-to') {
    const env = loadEnv(data.envId);
    if (env.status !== 'completed') throw new Fail(400, 'It can be filed once everyone has signed.');
    if (env.docId) throw new Fail(400, 'This signed copy is already in a transaction file.');
    const ft = find('transactions', String(data.txId || ''));
    if (!ft || !access.allowedTx(ft.id)) throw new Fail(404, 'Transaction not found.');
    const doc = await fileSigned(db, env, ft.id, String(data.item || 'other'), me.email);
    const next = await mutate(db, 'envelopes', env.id, me.email, (e) => ({ ...e, txId: ft.id, docId: doc.id, filedAt: nowIso(), noFile: false, events: [...e.events, ev(`Filed in ${ft.name} by ${me.name || me.email}`)] }));
    return json({ envelope: publicEnvelope(next), doc });
  }

  // Not every signed copy belongs in a transaction file (commission agreements, side letters…).
  if (route === 'no-file') {
    const env = loadEnv(data.envId);
    if (env.status !== 'completed') throw new Fail(400, 'This can be set once everyone has signed.');
    if (env.docId) throw new Fail(400, 'This signed copy is already in a transaction file.');
    const on = data.value !== false;
    const who = me.name || me.email;
    const next = await mutate(db, 'envelopes', env.id, me.email, (e) => ({ ...e, noFile: on, noFileBy: on ? me.email : null, noFileAt: on ? nowIso() : null, events: [...e.events, ev(on ? `Marked as not needing a transaction file by ${who}` : `Moved back to Needs filing by ${who}`)] }));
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

  // Identity check: a signer who opens the link from our email is confirmed by that email.
  // Any other way in (a texted or copied link) needs the 6-digit code we email them.
  const needCode = !!mail;
  const vmac = (exp) => createHmac('sha256', 'verify|' + secret).update(`${env0.id}|${s0.id}|${s0.nonce}|${exp}`).digest('base64url');
  const verified = () => { if (!needCode) return true; const [exp, sig] = String(req.headers.get('x-sign-verify') || '').split('.'); return Number(exp) > Date.now() && !!sig && sameMac(sig, vmac(exp)); };
  const mask = (e) => { const [u, d] = String(e).split('@'); return (u.length <= 2 ? u[0] + '*' : u[0] + '*'.repeat(Math.min(6, u.length - 2)) + u.at(-1)) + '@' + d; };

  if (action === 'code' && req.method === 'POST') {
    if (!needCode) return json({ ok: true });
    if (env0.status !== 'sent' || s0.status === 'signed' || s0.status === 'declined' || s0.status === 'queued') throw new Fail(400, 'This request isn’t open for you to sign.');
    if (s0.codeSentAt && Date.now() - new Date(s0.codeSentAt) < 30000) throw new Fail(429, 'A code was just sent. Check your email (and spam folder), or try again in 30 seconds.');
    const code = String(randomInt(0, 1000000)).padStart(6, '0');
    const c = { heading: 'Your signing code', lines: [`Use this code to open “${env0.name}”:`, code, 'It works for 10 minutes. If you didn’t ask for it, you can ignore this email.'], footer: `Sent by Groundwork e-sign for ${env0.createdBy.name || 'your agent'}.` };
    if (!(await mail.send({ to: s0.email, subject: `${code} is your signing code`, html: emailHtml(c).replace(`>${code}<`, ` style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}<`), text: emailText(c) }).catch(() => false))) throw new Fail(502, 'The code email didn’t send. Try again in a minute.');
    await mutate(db, 'envelopes', env0.id, 'signer', (e) => {
      const s = e.signers.find((x) => x.id === s0.id);
      Object.assign(s, { codeHash: sha256(secret + '|' + s.id + '|' + code), codeExp: new Date(Date.now() + 600000).toISOString(), codeTries: 0, codeSentAt: nowIso() });
      e.events.push(ev(`Verification code emailed to ${s.email}`, { ip }));
      return e;
    });
    return json({ ok: true, to: mask(s0.email) });
  }
  if (action === 'email-link' && req.method === 'POST') {
    if (!needCode) return json({ ok: true });
    const { data } = await readBody(req);
    if (!sameMac(String(data.key || '').slice(0, 32).padEnd(32, '-'), emailKey(secret, env0.id, s0.id, s0.nonce))) throw new Fail(400, 'Use the code instead.');
    if (env0.status !== 'sent' || !['sent', 'viewed'].includes(s0.status)) return json({ ok: true });
    await mutate(db, 'envelopes', env0.id, 'signer', (e) => {
      const s = e.signers.find((x) => x.id === s0.id);
      if (!s.verifiedAt) { Object.assign(s, { verifiedAt: nowIso(), verifyIp: ip, verifiedBy: 'email' }); e.events.push(ev(`${s.name} opened the signing link emailed to ${s.email}`, { ip })); }
      return e;
    });
    const exp = String(Date.now() + 12 * 3600000);
    return json({ ok: true, vt: exp + '.' + vmac(exp) });
  }
  if (action === 'verify' && req.method === 'POST') {
    const { data } = await readBody(req);
    const code = String(data.code || '').replace(/\D/g, '');
    let ok = false;
    await mutate(db, 'envelopes', env0.id, 'signer', (e) => {
      const s = e.signers.find((x) => x.id === s0.id);
      if (!s.codeHash || new Date(s.codeExp) < new Date()) throw new Fail(400, 'That code expired. Send a new one.');
      if ((s.codeTries || 0) >= 5) throw new Fail(429, 'Too many tries. Send a new code.');
      ok = code.length === 6 && sameMac(sha256(secret + '|' + s.id + '|' + code), s.codeHash);
      if (!ok) { s.codeTries = (s.codeTries || 0) + 1; return e; }
      Object.assign(s, { codeHash: null, codeTries: 0, verifiedAt: nowIso(), verifyIp: ip, verifiedBy: 'code' });
      e.events.push(ev(`${s.name} confirmed their identity with the code emailed to ${s.email}`, { ip }));
      return e;
    });
    if (!ok) throw new Fail(400, 'That code isn’t right. Check the latest email and try again.');
    const exp = String(Date.now() + 12 * 3600000);
    return json({ ok: true, vt: exp + '.' + vmac(exp) });
  }

  // Download the finished copy.
  if (action === 'download' && req.method === 'GET') {
    if (env0.status !== 'completed') return json({ error: 'Not everyone has signed yet.' }, 400);
    const u = await storage.downloadUrl(env0.finalPath, signedName(env0), 120);
    return new Response(null, { status: 302, headers: { Location: u, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  }

  if (action === 'certificate' && req.method === 'GET') {
    if (env0.status !== 'completed' || !env0.cert) return json({ error: 'There’s no separate certificate for this document.' }, 404);
    const u = await storage.downloadUrl(env0.cert.path, env0.cert.fileName, 120);
    return new Response(null, { status: 302, headers: { Location: u, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  }

  // What the signer sees.
  if (action === 'info' && req.method === 'GET') {
    let env = env0;
    if (env.status === 'sent' && s0.status !== 'signed' && s0.status !== 'queued') {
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
    const base = { status: env.status, name: env.name, sender: env.createdBy, signer: { name: s.name, email: s.email, status: s.status }, cert: !!env.cert };
    if (env.status === 'sent' && s.status === 'queued') return json({ ...base, waitingFor: env.signers.filter((x) => x.status !== 'signed' && (x.order || 1) === turnOf(env)).map((x) => x.name) });
    if (env.status === 'voided') return json({ ...base, voidReason: env.voidReason });
    if (env.status === 'declined' || env.status === 'completed' || s.status === 'signed') return json({ ...base, others: env.signers.filter((x) => x.id !== s.id).map((x) => ({ name: x.name, status: x.status })) });
    if (!verified()) return json({ status: env.status, name: env.name, sender: env.createdBy, signer: { name: s.name, email: mask(s.email), status: s.status }, needsCode: true });
    return json({
      ...base, message: env.message, consented: !!s.consentAt,
      fields: env.fields.filter((f) => f.signerId === s.id).map(({ signerId, ...f }) => f),
      others: env.signers.filter((x) => x.id !== s.id).map((x) => ({ name: x.name, role: x.role, status: x.status })),
      pdfUrl: await storage.downloadUrl(env.originalPath, null, 900),
      today: azDate(nowIso()),
    });
  }

  if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
  if (env0.status === 'sent' && ['sent', 'viewed'].includes(s0.status) && !verified()) throw new Fail(401, 'Confirm it’s you with the emailed code first.');
  const { data } = await readBody(req);
  const open = (e, s) => { if (e.status !== 'sent') throw new Fail(400, 'This request is no longer open for signing.'); if (s.status === 'signed' || s.status === 'declined') throw new Fail(400, 'You already finished this request.'); if (s.status === 'queued') throw new Fail(400, 'It isn’t your turn to sign yet. You’ll get an email when it is.'); };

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

  // If finishing fails, note it on the request so the sender can see why someone got stuck.
  if (action === 'finish') return finish().catch(async (e) => {
    await mutate(db, 'envelopes', env0.id, 'signer', (x) => (x.status === 'sent' ? { ...x, events: [...x.events, ev(`${s0.name} tried to finish but couldn’t: ${e.status && e.status < 500 ? e.message : 'server error'}`, { ip })] } : null)).catch(() => {});
    throw e;
  });
  async function finish() {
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
    const dir = `${env0.txId ? env0.txId + "/esign" : "esign"}/${env0.id}/${s0.id}-${randomBytes(4).toString("hex")}`;
    const sigPath = sig ? await storage.put(dir + '-signature.png', sig, 'image/png') : null;
    const initPath = init ? await storage.put(dir + '-initials.png', init, 'image/png') : null;
    let released = [];
    const env = await mutate(db, 'envelopes', env0.id, 'signer', (e) => {
      const s = e.signers.find((x) => x.id === s0.id); open(e, s);
      Object.assign(s, { status: 'signed', signedAt, ip, ua, sigPath, initPath, sigSha256: sig ? sha256(sig) : null });
      e.values = { ...e.values, ...values };
      e.events.push(ev(`Signed by ${s.name}${sig ? ' (signature fingerprint ' + sha256(sig).slice(0, 16) + '…)' : ''}`, { ip }));
      released = release(e);
      if (released.length) e.events.push(ev(`Next in the signing order: ${e.signers.filter((x) => released.includes(x.id)).map((x) => `${x.name} <${x.email}>`).join(', ')}`));
      return e;
    });
    // Email whoever is up next in the signing order.
    if (mail && released.length) {
      const sent = [];
      for (const s of env.signers.filter((x) => released.includes(x.id))) if (await sendInvite(mail, env, s, emailSignUrl(origin, secret, env, s)).catch(() => false)) sent.push(s.email);
      if (sent.length) await mutate(db, 'envelopes', env.id, 'esign', (e) => ({ ...e, events: [...e.events, ev(`Signing link emailed to ${sent.join(', ')}`)] })).catch(() => {});
    }
    let status = env.status;
    if (env.signers.every((x) => x.status === 'signed')) status = (await maybeFinalize(ctx, env.id).catch(() => ({ status: 'sent' }))).status;
    return json({ ok: true, status });
  }

  return json({ error: 'Not found.' }, 404);
}
