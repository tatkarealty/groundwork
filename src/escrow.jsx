// Open escrow: once the contract is uploaded and title/escrow is on the file, one button
// drafts the opening email to title and the lender with the documents attached. It goes out
// from the agent's own mailbox and is logged on the transaction and the client.
import { useApp, contactOf } from './ctx.js';
import { Icon, Modal, Field, ConfirmButtons } from './ui.jsx';
import { fullName, primaryPhone, primaryEmail, stamp, phoneFmt } from './lib.js';
import { useComm } from './comm.js';
import { PartyForm, editParty } from './tx.jsx';
import { TX_TYPES, ESCROW, ESCROW_MAX_BYTES, TITLE_ROLES, LENDER_ROLES, OTHER_SIDE_ROLES, ESCROW_CC_ROLES, escrowDraft } from './txdata.js';

const { useState } = React;
const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const itemName = (tx, key) => TX_TYPES[tx.type]?.items.find((i) => i.key === key)?.name || key;
const low = (e) => String(e || '').trim().toLowerCase();

export function EscrowCard({ tx, docs, save }) {
  const { account, toast } = useApp();
  const cfg = ESCROW[tx.type];
  const [adding, setAdding] = useState(null); // 'title' | 'lender'
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null); // party index
  if (!cfg || tx.status !== 'Open') return null;
  const parties = tx.parties || [];
  const titles = parties.filter((p) => TITLE_ROLES.includes(p.role) && p.email);
  const lenders = parties.filter((p) => LENDER_ROLES.includes(p.role) && p.email);
  const otherSide = parties.filter((p) => ESCROW_CC_ROLES.includes(p.role) && p.email);
  const cash = tx.details?.financing === 'Cash';
  const needDocs = cfg.need.map((k) => ({ key: k, name: itemName(tx, k), doc: docs.find((d) => d.item === k && d.versions?.length) }));
  const docsReady = needDocs.every((d) => d.doc);
  const ready = titles.length > 0 && docsReady;
  const sent = tx.escrow;
  // A party on the card, with a pencil to fix a typo in the name or email.
  const partyLine = (p, roles) => {
    const i = parties.indexOf(p);
    if (editing === i) return <PartyForm key={i} idp={'esc-e' + i} initial={p} roles={roles} onSave={(n) => { if (editParty(tx, save, i, n)) toast('Saved'); setEditing(null); }} onCancel={() => setEditing(null)} />;
    return (
      <div className="esc-party" key={i}>
        <div className="sub-line ellipsis grow">{p.name}{p.company ? ` · ${p.company}` : ''} · {p.email}</div>
        <button className="icon-btn xs" id={'esc-edit-' + i} aria-label={'Edit ' + p.name} title="Edit" onClick={() => { setEditing(i); setAdding(null); }}><Icon name="edit" size={12} /></button>
      </div>
    );
  };
  const addParty = (p, label) => { save({ parties: [...parties, p] }, `Added ${p.role.toLowerCase()}: ${p.name}`); setAdding(null); toast(label + ' added'); };

  const Row = ({ ok, label, children, soft }) => (
    <div className={'esc-row' + (ok ? ' ok' : soft ? ' soft' : '')}>
      <span className="esc-ic" aria-hidden="true">{ok ? <Icon name="check" size={12} stroke={3} /> : null}</span>
      <div className="grow" style={{ minWidth: 0 }}><div className="esc-label">{label}</div>{children}</div>
    </div>
  );
  return (
    <div className="panel esc-card" id="escrow-card">
      {open && <EscrowModal tx={tx} docs={docs} onClose={() => setOpen(false)} />}
      <div className="scard-h"><Icon name="mail" size={15} /><span className="grow">Open escrow</span>{sent ? <span className="pill xs good">Sent</span> : ready ? <span className="pill xs blue">Ready</span> : null}</div>
      {sent && <div className="esc-sent">Sent {stamp(sent.at)} by {sent.by?.name || sent.by?.email} to {[...sent.to, ...(sent.cc || [])].join(', ')}, with {sent.docs.join(', ')}.</div>}
      <div className="esc-rows">
        <Row ok={titles.length > 0} label="Title / escrow">
          {titles.length ? titles.map((p) => partyLine(p, TITLE_ROLES))
            : adding === 'title' ? <QuickParty roles={TITLE_ROLES} onSave={(p) => addParty(p, 'Title')} onCancel={() => setAdding(null)} />
            : <button className="linkish esc-add" id="esc-add-title" onClick={() => setAdding('title')}>Add title or escrow email</button>}
        </Row>
        <Row ok={lenders.length > 0 || cash} soft label="Lender">
          {lenders.length ? lenders.map((p) => partyLine(p, LENDER_ROLES))
            : cash ? <div className="sub-line">Cash purchase, no lender</div>
            : adding === 'lender' ? <QuickParty roles={LENDER_ROLES} onSave={(p) => addParty(p, 'Lender')} onCancel={() => setAdding(null)} />
            : <div className="sub-line"><button className="linkish esc-add" id="esc-add-lender" onClick={() => setAdding('lender')}>Add lender email</button> <span className="dim">· optional</span></div>}
        </Row>
        <Row ok={otherSide.length > 0} soft label="Other agent / TC (copied)">
          {otherSide.map((p) => partyLine(p, OTHER_SIDE_ROLES))}
          {adding === 'other' ? <QuickParty roles={OTHER_SIDE_ROLES} onSave={(p) => addParty(p, p.role === "Other side's TC" ? 'TC' : 'Agent')} onCancel={() => setAdding(null)} />
            : <div className="sub-line"><button className="linkish esc-add" id="esc-add-other" onClick={() => setAdding('other')}>{otherSide.length ? 'Add another' : 'Add the other agent or their TC'}</button>{!otherSide.length && <span className="dim"> · optional</span>}</div>}
        </Row>
        {needDocs.map((d) => (
          <Row key={d.key} ok={!!d.doc} label={d.name}>
            <div className="sub-line ellipsis">{d.doc ? d.doc.versions.at(-1).fileName : 'Upload it to the checklist to open escrow'}</div>
          </Row>
        ))}
      </div>
      <div className="esc-foot">
        <button className={'btn sm' + (sent ? '' : ' primary')} id="esc-draft" disabled={!ready || !account} onClick={() => setOpen(true)}><Icon name="mail" size={14} />{sent ? 'Send again' : 'Draft escrow email'}</button>
        {!account ? <span className="dim">Works on the live site.</span> : !ready && <span className="dim">{!titles.length ? 'Add title or escrow first.' : 'Upload the contract first.'}</span>}
      </div>
    </div>
  );
}

function QuickParty({ roles, onSave, onCancel }) {
  const [f, setF] = useState({ role: roles[0], name: '', company: '', phone: '', email: '' });
  const ok = f.name.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim());
  const save = () => ok && onSave({ ...f, name: f.name.trim(), company: f.company.trim(), email: f.email.trim() });
  return (
    <div className="esc-quick" onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') onCancel(); }}>
      {roles.length > 1 && <select className="input sm" aria-label="Role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{roles.map((r) => <option key={r}>{r}</option>)}</select>}
      <input className="input sm" id="esc-q-name" placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
      <input className="input sm" id="esc-q-company" placeholder="Company" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
      <input className="input sm" id="esc-q-email" type="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      <ConfirmButtons onSave={save} onCancel={onCancel} disabled={!ok} />
    </div>
  );
}

function EscrowModal({ tx, docs, onClose }) {
  const { s, dispatch, toast, account } = useApp();
  const comm = useComm(account);
  const cfg = ESCROW[tx.type];
  const c = contactOf(s, tx.contactId);
  const me = s.users.find((u) => low(u.email) === low(account?.email)) || {};
  const files = docs.filter((d) => d.versions?.length);
  const [pick, setPick] = useState(() => new Set(files.filter((d) => cfg.attach.includes(d.item)).map((d) => d.id)));
  const names = files.filter((d) => pick.has(d.id)).map((d) => d.name);
  const client = c ? { name: fullName(c), email: primaryEmail(c), phone: primaryPhone(c) ? phoneFmt(primaryPhone(c)) : '' } : null;
  // The message follows the attachment picks until the agent edits it.
  const draft = escrowDraft({ tx, client, docNames: names, me: { name: account?.name || me.name, signature: me.signature } });
  const [subject, setSubject] = useState(draft.subject);
  const [edited, setEdited] = useState(null);
  const body = edited ?? draft.body;
  const setBody = setEdited;
  // Who can get it: the parties on the file. The client isn't offered here: title contacts them
  // directly, and the other side is copied on this email.
  const people = (tx.parties || []).filter((p) => p.email).map((p) => ({ email: low(p.email), name: p.name, role: p.role }))
    .filter((p, i, a) => a.findIndex((x) => x.email === p.email) === i);
  const isMain = (p) => TITLE_ROLES.includes(p.role) || LENDER_ROLES.includes(p.role);
  const [to, setTo] = useState(() => new Set(people.filter(isMain).map((p) => p.email)));
  const [cc, setCc] = useState(() => new Set(people.filter((p) => !isMain(p) && ESCROW_CC_ROLES.includes(p.role)).map((p) => p.email)));
  const [copyMe, setCopyMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const flip = (set, setter, v) => { const n = new Set(set); n.has(v) ? n.delete(v) : n.add(v); setter(n); };
  const total = files.filter((d) => pick.has(d.id)).reduce((n, d) => n + (d.versions.at(-1).size || 0), 0);
  const tooBig = total > ESCROW_MAX_BYTES;
  const send = async () => {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/comm/escrow', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ txId: tx.id, to: [...to], cc: [...cc].filter((e) => !to.has(e)), subject, body, docIds: [...pick], copyMe }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'The email didn’t send. Try again.');
      dispatch({ type: 'rec/merge', kind: 'transactions', rec: d.tx });
      if (d.activity) dispatch({ type: 'rec/merge', kind: 'activities', rec: d.activity });
      toast('Escrow email sent'); onClose();
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const pickRow = (p, set, setter, id) => (
    <label key={id + p.email} className="esc-pick"><input type="checkbox" checked={set.has(p.email)} onChange={() => flip(set, setter, p.email)} /><span className="grow ellipsis"><b>{p.name}</b> <span className="dim">· {p.role} · {p.email}</span></span></label>
  );
  return (
    <Modal wide title="Open escrow" icon="mail" onClose={onClose} footer={<>
      <span className="err-line" role="alert" style={{ margin: 0, marginRight: 'auto' }}>{err}</span>
      <button className="btn ghost" onClick={onClose}>Cancel</button>
      <button className="btn primary" id="esc-send" disabled={busy || !to.size || !pick.size || tooBig || !subject.trim() || !body.trim() || comm?.email === false} onClick={send}>{busy ? 'Sending…' : 'Send email'}</button>
    </>}>
      <div className="modal-b one esc-modal">
        {comm && (comm.mailbox ? <div className="dim esc-from">Sends from your mailbox: <b>{comm.emailFrom}</b>. It’ll be in your Sent folder too.</div>
          : comm.email ? <div className="banner" style={{ margin: 0 }}>This will send as <b>{comm.emailFrom}</b> with replies to you. <a href="#email" onClick={onClose}>Connect Outlook or Gmail</a> so it comes from your own address.</div>
          : <div className="banner warn-banner" style={{ margin: 0 }}>Email isn’t set up. <a href="#email" onClick={onClose}>Connect your mailbox</a> first.</div>)}
        <div className="esc-who">
          <div><div className="esc-h">To</div>{people.filter(isMain).map((p) => pickRow(p, to, setTo, 'to'))}{!people.some(isMain) && <div className="dim">Add title or the lender under Parties.</div>}</div>
          {people.some((p) => !isMain(p)) && <div><div className="esc-h">Cc</div>{people.filter((p) => !isMain(p)).map((p) => pickRow(p, cc, setCc, 'cc'))}</div>}
          <label className="esc-pick"><input type="checkbox" checked={copyMe} onChange={() => setCopyMe(!copyMe)} /><span>Send me a copy</span></label>
        </div>
        <Field label="Subject" full><input className="input" id="esc-subject" value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
        <Field label="Message" full><textarea className="input esc-body" id="esc-body" rows={13} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <div>
          <div className="esc-h">Attachments <span className="dim" style={{ fontWeight: 400 }}>· {kb(total)} of 15 MB</span></div>
          <div className="rv-docs" role="group" aria-label="Documents to attach">
            {files.length ? files.map((d) => { const v = d.versions.at(-1); return (
              <label key={d.id} className="rv-doc"><input type="checkbox" checked={pick.has(d.id)} onChange={() => flip(pick, setPick, d.id)} /><span className="grow ellipsis"><b>{d.name}</b><span className="dim"> · {v.fileName}</span></span><span className="dim num">{kb(v.size || 0)}</span></label>
            ); }) : <div className="empty">Upload documents to the checklist first.</div>}
          </div>
          {tooBig && <div className="err-line" style={{ marginTop: 8 }}>That’s over 15 MB, which many title companies’ email won’t accept. Leave a file out and send it separately.</div>}
        </div>
      </div>
    </Modal>
  );
}
