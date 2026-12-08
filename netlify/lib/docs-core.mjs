// /api/docs/* — upload links, recording uploads, broker review, and downloads.
// Every change is stamped here on the server (who, when), so the history can't be edited
// from a browser, and nothing is ever deleted.
import { randomBytes } from 'node:crypto';
import { makeAccess } from './access.mjs';
import { ALLOWED_TYPES, MAX_BYTES, safeName } from './storage.mjs';
import { TX_TYPES } from '../../src/txdata.js';
import { reviewRoutes } from './review-core.mjs';

const id = (p) => p + randomBytes(6).toString('hex');
const nowIso = () => new Date().toISOString();

export async function handleDocs(req, { me, db, storage, json, readBody, authUsers = {}, mail = null, secret = '', base = '', company = '' }) {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/docs\/?/, '').replace(/\/$/, '');
  if (!storage) return json({ error: 'Document storage isn’t connected.' }, 503);

  const rows = await db.all();
  const access = makeAccess(me, rows, authUsers);
  const find = (kind, rid) => rows.find((r) => r.kind === kind && r.id === rid)?.data;
  const by = { email: me.email, name: me.name };

  async function loadTx(txId) {
    const tx = find('transactions', txId);
    if (!tx || !access.allowedTx(txId)) return null;
    return tx;
  }
  const itemName = (tx, key) => TX_TYPES[tx.type]?.items.find((i) => i.key === key)?.name;

  /* ---- download (GET) ---- */
  if (route === 'file' && req.method === 'GET') {
    const doc = find('docs', url.searchParams.get('docId') || '');
    if (!doc || !access.allowedTx(doc.txId)) return json({ error: 'Not found.' }, 404);
    const v = doc.versions[Number(url.searchParams.get('v') ?? doc.versions.length - 1)] || doc.versions.at(-1);
    if (!v) return json({ error: 'No file.' }, 404);
    // ?cert=1 opens the Certificate of Completion that goes with an e-signed version.
    const f = url.searchParams.get('cert') ? v.cert : v;
    if (!f?.path) return json({ error: 'No certificate for this file.' }, 404);
    const signed = await storage.downloadUrl(f.path, url.searchParams.get('download') ? f.fileName : null);
    // ?json=1: the iPhone app asks for the short-lived link and opens it itself.
    if (url.searchParams.get('json')) return json({ url: signed, fileName: f.fileName, type: f.type || null });
    return new Response(null, { status: 302, headers: { Location: signed, 'Cache-Control': 'no-store' } });
  }
  if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
  const { data } = await readBody(req);

  /* ---- outside broker review (emailed link) ---- */
  if (['send-review', 'review-resend', 'review-cancel'].includes(route)) {
    const out = await reviewRoutes(route, data, { me, db, find, access, json, mail, secret, base, company, rows });
    if (out) return out;
  }

  /* ---- step 1: get a one-time upload link ---- */
  if (route === 'upload') {
    const tx = await loadTx(String(data.txId || ''));
    if (!tx) return json({ error: 'Transaction not found.' }, 404);
    const type = String(data.type || '');
    const size = Number(data.size) || 0;
    if (!ALLOWED_TYPES.includes(type)) return json({ error: 'Upload a PDF, image, Word or Excel file.' }, 400);
    if (size <= 0 || size > MAX_BYTES) return json({ error: 'Files must be under 50 MB.' }, 400);
    let docId = String(data.docId || '');
    if (docId) { const d = find('docs', docId); if (!d || d.txId !== tx.id) return json({ error: 'Document not found.' }, 404); }
    else docId = id('doc');
    const path = `${tx.id}/${docId}/${id('v')}-${safeName(data.fileName)}`;
    return json({ uploadUrl: await storage.uploadUrl(path), path, docId });
  }

  /* ---- step 2: record the uploaded file on the checklist ---- */
  if (route === 'commit') {
    const tx = await loadTx(String(data.txId || ''));
    if (!tx) return json({ error: 'Transaction not found.' }, 404);
    const docId = String(data.docId || '');
    const path = String(data.path || '');
    if (!/^doc[0-9a-f]{12}$/.test(docId) || !path.startsWith(`${tx.id}/${docId}/`) || path.includes('..')) return json({ error: 'Bad upload.' }, 400);
    const obj = await storage.exists(path);
    if (!obj) return json({ error: 'The file didn’t finish uploading. Try again.' }, 400);
    const existing = find('docs', docId);
    const item = existing?.item || (itemName(tx, data.item) ? data.item : 'other');
    const version = { path, fileName: String(data.fileName || 'document').slice(0, 200), size: obj.metadata?.size || Number(data.size) || 0, type: obj.metadata?.mimetype || data.type, at: nowIso(), by };
    const doc = existing
      ? { ...existing, versions: [...existing.versions, { ...version, prevStatus: existing.status, prevReview: existing.review || null, prevSubmittedAt: existing.submittedAt || null }], status: 'submitted', submittedAt: version.at, review: null, history: [...existing.history, { at: version.at, by, action: 'uploaded', note: 'New version: ' + version.fileName }] }
      : { id: docId, txId: tx.id, item, name: item === 'other' ? String(data.name || version.fileName).slice(0, 120) : itemName(tx, item), versions: [version], status: 'submitted', submittedAt: version.at, review: null, created: version.at, history: [{ at: version.at, by, action: 'uploaded', note: version.fileName }] };
    await db.upsert([{ kind: 'docs', id: doc.id, data: doc }], me.email);
    return json({ doc });
  }

  /* ---- broker review ---- */
  if (route === 'review') {
    // The broker reviews everything; a team lead reviews their own team's files.
    const doc = find('docs', String(data.docId || ''));
    if (!doc || !access.allowedTx(doc.txId)) return json({ error: 'Document not found.' }, 404);
    const rtx = find('transactions', doc.txId);
    if (!(me.role === 'owner' || (me.role === 'lead' && access.inScope(rtx?.agentId)))) return json({ error: 'Only the broker or your team lead can review documents.' }, 403);
    const decision = data.decision === 'approved' ? 'approved' : data.decision === 'rejected' ? 'rejected' : null;
    if (!decision) return json({ error: 'Choose approve or needs changes.' }, 400);
    const note = String(data.note || '').trim().slice(0, 2000);
    if (decision === 'rejected' && !note) return json({ error: 'Say what needs to change so the agent can fix it.' }, 400);
    const at = nowIso();
    const next = { ...doc, status: decision, review: { decision, note, at, by }, history: [...doc.history, { at, by, action: decision, note }] };
    const writes = [{ kind: 'docs', id: doc.id, data: next }];
    const tx = find('transactions', doc.txId);
    if (decision === 'rejected' && tx) {
      writes.push({ kind: 'tasks', id: id('t'), data: { title: `Fix document: ${doc.name}`, type: 'Paperwork', due: at, contactId: tx.contactId || null, done: false, agentId: tx.agentId || null, body: note, txId: tx.id } });
    }
    await db.upsert(writes.map((w) => (w.kind === 'tasks' ? { ...w, data: { id: w.id, ...w.data } } : w)), me.email);
    return json({ doc: next });
  }

  /* ---- delete a whole transaction file opened by mistake ---- */
  // The broker can delete any file. Agents and team leads can delete a file only while nothing in
  // it has been reviewed or signed. Every uploaded and signed PDF in it is deleted too, and a note
  // is left on the client's timeline.
  if (route === 'purge-tx') {
    const tx = find('transactions', String(data.txId || ''));
    if (!tx || !access.allowedTx(tx.id)) return json({ error: 'Transaction not found.' }, 404);
    if (String(data.confirm || '').trim().toLowerCase() !== 'delete') return json({ error: 'Type DELETE to confirm.' }, 400);
    const docs = rows.filter((r) => r.kind === 'docs' && r.data.txId === tx.id).map((r) => r.data);
    const envs = rows.filter((r) => r.kind === 'envelopes' && r.data.txId === tx.id).map((r) => r.data);
    const isOwner = me.role === 'owner';
    if (!isOwner) {
      const mine = access.inScope(tx.agentId) && (me.role === 'lead' || tx.agentId === access.myId);
      if (!mine) return json({ error: 'Only the agent on this file, their team lead or the broker can delete it.' }, 403);
      if (docs.some((d) => ['approved', 'rejected'].includes(d.status) || d.versions.some((v) => v.signed)) || envs.some((e) => e.status === 'completed'))
        return json({ error: 'Documents in this file have already been reviewed or signed, so only the broker can delete it.' }, 403);
    }
    const paths = new Set();
    for (const d of docs) for (const v of d.versions) { if (v.path) paths.add(v.path); if (v.cert?.path) paths.add(v.cert.path); }
    for (const e of envs) { if (e.finalPath) paths.add(e.finalPath); if (e.cert?.path) paths.add(e.cert.path); for (const x of e.signers || []) { if (x.sigPath) paths.add(x.sigPath); if (x.initPath) paths.add(x.initPath); } }
    const list = [...paths];
    for (let i = 0; i < list.length; i += 100) await storage.remove(list.slice(i, i + 100));
    const gone = [
      { kind: 'transactions', id: tx.id },
      ...docs.map((d) => ({ kind: 'docs', id: d.id })),
      ...envs.map((e) => ({ kind: 'envelopes', id: e.id })),
      ...rows.filter((r) => r.kind === 'tasks' && r.id.startsWith('txd-' + tx.id + '-')).map((r) => ({ kind: 'tasks', id: r.id })),
      ...(data.deleteDeal && tx.dealId && rows.some((r) => r.kind === 'deals' && r.id === tx.dealId) ? [{ kind: 'deals', id: tx.dealId }] : []),
    ];
    await db.remove(gone);
    const reason = String(data.reason || '').trim().slice(0, 300);
    if (tx.contactId) {
      const at = nowIso();
      const note = { id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), contactId: tx.contactId, type: 'note', at, by: access.myId, body: `Transaction file deleted by ${me.name || me.email}: ${tx.name} (${docs.reduce((n, d) => n + d.versions.length, 0)} files)${reason ? ' — ' + reason : ''}` };
      await db.upsert([{ kind: 'activities', id: note.id, data: note }], me.email);
      return json({ ok: true, removed: gone, note });
    }
    return json({ ok: true, removed: gone });
  }

  /* ---- delete a wrong file before it's reviewed ---- */
  // Only the newest file, only while it's waiting on review. The uploader, their team lead or the
  // broker can delete it. Once a file is approved or sent back it's part of the record and stays.
  if (route === 'remove') {
    const doc = find('docs', String(data.docId || ''));
    if (!doc || !access.allowedTx(doc.txId)) return json({ error: 'Document not found.' }, 404);
    const vi = doc.versions.length - 1;
    const v = doc.versions[vi];
    if (!v || Number(data.v) !== vi) return json({ error: 'Only the newest file can be deleted.' }, 400);
    if (doc.status !== 'submitted') return json({ error: 'This file has already been reviewed, so it’s kept with the transaction. Upload a new version instead.' }, 400);
    if (v.signed) return json({ error: 'E-signed copies are the legal record and can’t be deleted.' }, 400);
    if (rows.some((r) => r.kind === 'envelopes' && r.data.docId === doc.id && ['sent', 'finalizing'].includes(r.data.status))) return json({ error: 'This document is out for signature. Void the signing request first.' }, 400);
    const tx = find('transactions', doc.txId);
    const mayDelete = me.role === 'owner' || v.by?.email === me.email || (me.role === 'lead' && access.inScope(tx?.agentId));
    if (!mayDelete) return json({ error: 'Only the person who uploaded it, their team lead or the broker can delete this file.' }, 403);
    await storage.remove([v.path]);
    const at = nowIso();
    const versions = doc.versions.slice(0, -1);
    const next = {
      ...doc, versions,
      status: versions.length ? v.prevStatus || 'submitted' : 'missing',
      review: versions.length ? v.prevReview || null : null,
      submittedAt: versions.length ? v.prevSubmittedAt || versions.at(-1).at : null,
      history: [...doc.history, { at, by, action: 'removed', note: v.fileName }],
    };
    await db.upsert([{ kind: 'docs', id: doc.id, data: next }], me.email);
    return json({ doc: next });
  }

  return json({ error: 'Not found.' }, 404);
}
