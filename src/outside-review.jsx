// Send documents to a broker or compliance team who isn't on Groundwork, and track it.
import { useApp } from './ctx.js';
import { Icon, Modal, Field } from './ui.jsx';
import { stamp } from './lib.js';

const { useState } = React;
const post = async (path, body) => {
  const r = await fetch('/api/docs/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'That didn’t go through. Try again.');
  return d;
};
const STATE = { open: 'Waiting on review', done: 'Review finished', cancelled: 'Cancelled' };

export function SendReviewModal({ tx, docs, onClose }) {
  const { s, dispatch, toast } = useApp();
  const ready = docs.filter((d) => d.versions?.length);
  // Start with what still needs a decision; remember the broker this company sent to last.
  const last = (s.reviewreqs || []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const [pick, setPick] = useState(() => new Set(ready.filter((d) => d.status === 'submitted').map((d) => d.id)));
  const [name, setName] = useState(last?.reviewer.name || '');
  const [email, setEmail] = useState(last?.reviewer.email || '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toggle = (id) => setPick((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const send = async () => {
    setBusy(true); setErr('');
    try { const d = await post('send-review', { txId: tx.id, docIds: [...pick], name, email, message: msg }); dispatch({ type: 'rr/merge', req: d.req }); toast(`Sent to ${name.split(' ')[0]} for review`); onClose(); } catch (e) { setErr(e.message); setBusy(false); }
  };
  const tone = { submitted: 'Waiting on review', approved: 'Approved', rejected: 'Needs changes', missing: 'Not uploaded' };
  return (
    <Modal title="Send for broker review" icon="mail" onClose={onClose} footer={<><span className="err-line" role="alert" style={{ margin: 0, marginRight: 'auto' }}>{err}</span><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" id="rv-send" disabled={busy || !pick.size || !name.trim() || !email.trim()} onClick={send}>{busy ? 'Sending…' : `Send ${pick.size || ''} document${pick.size === 1 ? '' : 's'}`}</button></>}>
      <div className="modal-b one">
        <p className="dim" style={{ margin: 0 }}>For a broker or compliance team who isn’t on Groundwork. They get an email link to open each document and approve it or send it back — no account needed. Their decisions show up here.</p>
        <div className="cap-two">
          <Field label="Broker’s name"><input className="input" id="rv-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jordan Lee" /></Field>
          <Field label="Email"><input className="input" id="rv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="compliance@brokerage.com" /></Field>
        </div>
        <div className="rv-docs" role="group" aria-label="Documents to send">
          {ready.length ? ready.map((d) => (
            <label key={d.id} className="rv-doc"><input type="checkbox" checked={pick.has(d.id)} onChange={() => toggle(d.id)} /><span className="grow"><b>{d.name}</b><span className="dim"> · {d.versions.at(-1).fileName}</span></span><span className={'pill xs ' + (d.status === 'approved' ? 'tone-good' : d.status === 'rejected' ? 'tone-warn' : '')}>{tone[d.status] || d.status}</span></label>
          )) : <div className="empty">Upload documents to the checklist first.</div>}
        </div>
        <Field label="Note to the broker (optional)" full><textarea className="input" rows={2} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Contract and disclosures for 6110 N 19th Pl — closing 12/20." /></Field>
      </div>
    </Modal>
  );
}

export function OutsideReviews({ tx, docs }) {
  const { s, dispatch, toast, account } = useApp();
  const reqs = (s.reviewreqs || []).filter((r) => r.txId === tx.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [busy, setBusy] = useState(null);
  if (!reqs.length) return null;
  const act = async (r, path, msg) => { setBusy(r.id + path); try { const d = await post(path, { id: r.id }); dispatch({ type: 'rr/merge', req: d.req }); toast(msg); } catch (e) { toast(e.message); } setBusy(null); };
  return (
    <div className="panel" id="outside-reviews">
      <div className="scard-h"><Icon name="mail" size={15} /><span className="grow">Outside review</span></div>
      {reqs.map((r) => {
        const mine = docs.filter((d) => r.docIds.includes(d.id));
        const decided = mine.filter((d) => r.decisions?.[d.id] && r.decisions[d.id].v === d.versions.length - 1).length;
        const expired = r.status === 'open' && Date.parse(r.expiresAt) < Date.now();
        return (
          <div className="rv-req" key={r.id} id={'rr-' + r.id}>
            <div className="row" style={{ gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}><b>{r.reviewer.name}</b><span className="dim">{r.reviewer.email}</span></div>
            <div className="dim rv-meta">{expired ? 'Link expired' : STATE[r.status]} · {decided} of {mine.length} reviewed · sent {stamp(r.createdAt)}{r.openedAt ? ' · opened' : ' · not opened yet'}</div>
            {r.status !== 'cancelled' && <div className="row" style={{ gap: 6, marginTop: 6 }}>
              <button className="btn xs" disabled={!!busy} onClick={() => act(r, 'review-resend', 'Fresh link sent')}>Resend link</button>
              {r.status === 'open' && <button className="btn xs ghost" disabled={!!busy} onClick={() => { if (confirm(`Cancel this review? ${r.reviewer.name}’s link stops working.`)) act(r, 'review-cancel', 'Review cancelled'); }}>Cancel</button>}
            </div>}
          </div>
        );
      })}
    </div>
  );
}
