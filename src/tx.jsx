import { useApp, go, contactOf, userName, canReview, reviewQueue, relInfo } from './ctx.js';
import { Icon, Modal, Field, ConfirmButtons, ConfirmSelect } from './ui.jsx';
import { fullName, shortDate, stamp, uid, iso, dayDiff, money, moneyFull, dateInput, num, phoneFmt, fromInputs } from './lib.js';
import { Signatures, VerifyPdf, isPdf } from './esign.jsx';
import { SendReviewModal, OutsideReviews } from './outside-review.jsx';
import { EscrowCard } from './escrow.jsx';
import { setLayout, previewAllowed } from './tx2.jsx';
import { TX_TYPES, DATE_LABELS, PARTY_ROLES, DOC_STATUS, reviewDaysLeft, RETENTION_YEARS } from './txdata.js';

const { useState, useRef } = React;
const EXT_TYPES = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', txt: 'text/plain' };
export const fileType = (f) => f.type || EXT_TYPES[(f.name.split('.').pop() || '').toLowerCase()] || '';
export const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

export const txDocs = (s, txId) => (s.docs || []).filter((d) => d.txId === txId);
export function txProgress(s, tx) {
  const items = TX_TYPES[tx.type]?.items || [];
  const docs = txDocs(s, tx.id);
  const req = items.filter((i) => i.required);
  const approved = req.filter((i) => docs.some((d) => d.item === i.key && d.status === 'approved')).length;
  const waiting = docs.filter((d) => d.status === 'submitted').length;
  const fix = docs.filter((d) => d.status === 'rejected').length;
  // Optional ("if applicable") items count as done once approved or marked not needed.
  const na = tx.na || [];
  const opt = items.filter((i) => !i.required);
  const optDone = opt.filter((i) => docs.some((d) => d.item === i.key && d.status === 'approved') || (na.includes(i.key) && !docs.some((d) => d.item === i.key && d.versions.length))).length;
  return { approved, required: req.length, waiting, fix, pct: req.length ? Math.round((approved / req.length) * 100) : 0, done: approved + optDone, total: items.length, complete: approved === req.length && optDone === opt.length };
}
export function nextDate(tx) {
  const keys = TX_TYPES[tx.type]?.dates || [];
  return keys.map((k) => ({ k, d: tx.dates?.[k] })).filter((x) => x.d && dayDiff(x.d + 'T12:00') >= 0 && x.k !== 'acceptance' && x.k !== 'listed').sort((a, b) => a.d.localeCompare(b.d))[0];
}
export const relDays = (d) => { const n = dayDiff(d + 'T12:00'); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : n === -1 ? 'yesterday' : `${-n} days ago`; };

/* ---------- list ---------- */
export function Transactions({ tab: tabArg }) {
  const { s, open, account, sync } = useApp();
  const isOwner = canReview(account);
  const queue = reviewQueue(s, account, sync?.meta?.external).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const tab = tabArg === 'review' && isOwner ? 'review' : tabArg === 'closed' ? 'closed' : 'open';
  const txs = (s.transactions || []).filter((t) => (tab === 'closed' ? t.status !== 'Open' : t.status === 'Open')).sort((a, b) => (b.updated || b.created).localeCompare(a.updated || a.created));
  return (
    <>
      <div className="page-head">
        <h1>Transactions <span className="h1-sub">{{ open: 'Open files', review: 'Review queue', closed: 'Closed & cancelled' }[tab]}</span></h1>
        <span className="grow" />
        {account && <VerifyPdf />}
        <button className="btn primary" onClick={() => open({ kind: 'tx' })}><Icon name="plus" />New transaction</button>
      </div>

      {tab === 'review' ? <ReviewQueue docs={queue} /> : (
        <div className="card">
          {txs.length ? (
            <div className="table-wrap"><table className="grid">
              <thead><tr><th>Property / file</th><th>Type</th><th className="hide-sm">Client</th><th className="hide-sm">Agent</th><th>Documents</th><th className="hide-sm">Next date</th></tr></thead>
              <tbody>{txs.map((t) => {
                const p = txProgress(s, t); const c = contactOf(s, t.contactId); const nd = nextDate(t);
                return (
                  <tr key={t.id} onClick={() => go('tx-' + t.id)}>
                    <td><div className="pname">{t.name}</div><div className="sub-line">{t.status !== 'Open' ? t.status : 'Opened ' + shortDate(t.created)}</div></td>
                    <td><span className={'pill xs ' + (TX_TYPES[t.type]?.side === 'com' ? '' : 'blue')}>{TX_TYPES[t.type]?.name}</span></td>
                    <td className="hide-sm">{c ? fullName(c) : <span className="dim">—</span>}</td>
                    <td className="hide-sm">{userName(s, t.agentId).split(' ')[0]}</td>
                    <td style={{ minWidth: 170 }}>
                      <div className="row" style={{ gap: 8 }}><div className="bar grow"><i style={{ width: p.pct + '%', background: p.pct === 100 ? 'var(--good)' : undefined }} /></div><span className="num dim">{p.approved}/{p.required}</span></div>
                      <div className="sub-line">{[p.waiting && `${p.waiting} waiting on review`, p.fix && `${p.fix} need changes`].filter(Boolean).join(' · ') || (p.complete ? 'File complete' : p.pct === 100 ? 'Required docs approved' : '')}</div>
                    </td>
                    <td className="hide-sm">{nd ? <><div>{DATE_LABELS[nd.k]}</div><div className={'when' + (dayDiff(nd.d + 'T12:00') <= 2 ? ' today' : '')}>{shortDate(nd.d + 'T12:00')} · {relDays(nd.d)}</div></> : <span className="dim">—</span>}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          ) : <div className="empty big"><Icon name="folder" size={34} /><div>{tab === 'closed' ? 'No closed transactions yet.' : 'No open transactions. Start one from a deal, or click New transaction.'}</div></div>}
        </div>
      )}
    </>
  );
}

function ReviewQueue({ docs }) {
  const { s } = useApp();
  if (!docs.length) return <div className="card"><div className="empty big"><Icon name="check" size={34} /><div>Nothing waiting on review.</div></div></div>;
  return (
    <div className="card"><div className="list">
      {docs.map((d) => {
        const tx = (s.transactions || []).find((t) => t.id === d.txId); const left = reviewDaysLeft(d.submittedAt); const v = d.versions.at(-1);
        return (
          <div className="li review-row" key={d.id}>
            <span className={'days-left' + (left <= 2 ? ' urgent' : '')} title="Business days left in ADRE's 10-day review window"><b>{Math.max(left, 0)}</b><span>{left < 0 ? 'overdue' : 'days left'}</span></span>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="pname ellipsis">{d.name}</div>
              <div className="sub-line ellipsis">{tx?.name} · {TX_TYPES[tx?.type]?.name} · uploaded by {v?.by?.name || v?.by?.email} {stamp(v?.at)}{d.versions.length > 1 ? ` · version ${d.versions.length}` : ''}</div>
            </div>
            <a className="btn sm" href={`/api/docs/file?docId=${d.id}`} target="_blank" rel="noopener"><Icon name="eye" size={14} />View</a>
            <button className="btn sm primary" onClick={() => go('tx-' + d.txId)}>Review</button>
          </div>
        );
      })}
    </div></div>
  );
}

/* ---------- new transaction (the full intake popup) ---------- */
const PRICE_LABEL = { buyer: 'Purchase price', listing: 'List price', lease: 'Monthly rent', comsale: 'Sale price', comlease: 'Lease rate' };
const OTHER_AGENT = { buyer: 'Listing agent', listing: "Buyer's agent", lease: "Other side's agent", comsale: "Other side's broker", comlease: "Other side's broker" };
const CO_ROLE = { buyer: 'Co-buyer', listing: 'Co-seller', lease: 'Co-tenant', comsale: 'Co-buyer', comlease: 'Co-tenant' };
const FINANCED = ['buyer', 'comsale'];
const blankParty = () => ({ name: '', company: '', email: '', phone: '' });
const plusDays = (v, n) => { const [y, m, d] = v.split('-').map(Number); return dateInput(new Date(y, m - 1, d + n)); };

function guessType(s, contact, deal, allowed) {
  let t = 'buyer';
  if (deal) t = deal.pipeline === 'sellers' ? 'listing' : 'buyer';
  else if (contact) {
    const sides = contact.sides?.length ? contact.sides : ['res'];
    if (!sides.includes('res')) t = 'comsale';
    else if (['Listing Agreement', 'Active Listing'].includes(contact.stage)) t = 'listing';
  }
  return allowed.includes(t) ? t : allowed[0];
}

export function TxModal({ deal, contactId, onClose }) {
  const { s, dispatch, toast, sides = ['res', 'com'], account } = useApp();
  const types = Object.entries(TX_TYPES).filter(([, t]) => sides.includes(t.side));
  const allowed = types.map(([k]) => k);
  const contact0 = contactOf(s, deal?.contactId || contactId);
  const [f, setF] = useState(() => {
    const c = contact0, type = guessType(s, c, deal, allowed);
    const spouse = (c?.relationships || []).find((r) => ['Spouse', 'Partner'].includes(r.type));
    const sp = spouse ? relInfo(s, spouse) : null;
    const openDeals = c ? s.deals.filter((d) => d.contactId === c.id && !(s.transactions || []).some((t) => t.dealId === d.id)) : [];
    return {
      type, contactId: c?.id || '', agentId: deal?.agentId || c?.agentId || s.me,
      name: deal?.name || (type === 'listing' ? c?.details?.sellAddress || c?.address || '' : ''),
      mls: '', price: deal?.price ?? (type === 'listing' ? c?.details?.sellValue ?? '' : ''),
      dealId: deal?.id || openDeals[0]?.id || (c ? 'new' : ''),
      email: c?.emails?.[0]?.v || '', phone: c?.phones?.[0]?.v ? phoneFmt(c.phones[0].v) : '',
      co: { name: spouse?.name || '', email: sp?.email || '', phone: sp?.phone ? phoneFmt(sp.phone) : '' },
      dates: deal?.closeDate ? { coe: dateInput(deal.closeDate) } : {},
      earnest: '', commissionPct: deal?.commissionPct ?? 2.5, financing: c?.details?.loanType || '',
      other: blankParty(), escrow: blankParty(), lender: { ...blankParty(), company: c?.lender || '' },
      notes: '',
    };
  });
  const [filled, setFilled] = useState([]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setIn = (grp, k) => (e) => setF({ ...f, [grp]: { ...f[grp], [k]: e.target.value } });
  const c = contactOf(s, f.contactId);
  const type = TX_TYPES[f.type];
  const isRes = type.side === 'res';
  const contactDeals = c ? s.deals.filter((d) => d.contactId === c.id && (d.id === deal?.id || !(s.transactions || []).some((t) => t.dealId === d.id))) : [];
  const canNewDeal = c && ['buyer', 'listing'].includes(f.type);

  const setType = (e) => {
    const t = e.target.value;
    const keep = Object.fromEntries(Object.entries(f.dates).filter(([k]) => TX_TYPES[t].dates.includes(k)));
    setF({ ...f, type: t, dates: keep, dealId: f.dealId === 'new' && !(c && ['buyer', 'listing'].includes(t)) ? '' : f.dealId });
  };
  const setDate = (k) => (e) => {
    const v = e.target.value;
    const dates = { ...f.dates, [k]: v };
    const auto = [];
    // Arizona resale contract defaults (10-day inspection period); agents can change them.
    if (k === 'acceptance' && v && ['buyer', 'listing'].includes(f.type)) {
      if (type.dates.includes('inspectionEnd') && !dates.inspectionEnd) { dates.inspectionEnd = plusDays(v, 10); auto.push('inspectionEnd'); }
      if (type.dates.includes('lsu') && !dates.lsu) { dates.lsu = plusDays(v, 10); auto.push('lsu'); }
      if (type.dates.includes('earnest') && !dates.earnest) { dates.earnest = plusDays(v, 3); auto.push('earnest'); }
    }
    setFilled(auto.length ? auto : filled.filter((x) => x !== k));
    setF({ ...f, dates });
  };

  const emailBad = (v) => v.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
  const problems = [];
  if (!f.name.trim()) problems.push('Add the property address');
  if (emailBad(f.email) || emailBad(f.co.email) || [f.other, f.escrow, f.lender].some((p) => emailBad(p.email))) problems.push('Check the email addresses');
  const ok = !problems.length;

  const save = () => {
    if (!ok) return;
    const now = iso(Date.now());
    const dates = Object.fromEntries(Object.entries(f.dates).filter(([, v]) => v));
    const clean = (p) => ({ name: p.name.trim(), company: p.company.trim(), email: p.email.trim(), phone: p.phone.trim() });
    const parties = [
      f.co.name.trim() && { role: CO_ROLE[f.type], ...clean({ ...f.co, company: '' }) },
      (f.other.name.trim() || f.other.company.trim()) && { role: OTHER_AGENT[f.type], ...clean(f.other), name: f.other.name.trim() || f.other.company.trim() },
      (f.escrow.name.trim() || f.escrow.company.trim()) && { role: 'Escrow officer', ...clean(f.escrow), name: f.escrow.name.trim() || f.escrow.company.trim() },
      FINANCED.includes(f.type) && f.financing !== 'Cash' && (f.lender.name.trim() || f.lender.company.trim()) && { role: 'Lender', ...clean(f.lender), name: f.lender.name.trim() || f.lender.company.trim() },
    ].filter(Boolean);
    let dealId = f.dealId && f.dealId !== 'new' ? f.dealId : null;
    const price = num(f.price);
    if (f.dealId === 'new' && canNewDeal) {
      const pipeline = f.type === 'listing' ? 'sellers' : 'buyers';
      const stage = dates.acceptance ? 'Pending' : f.type === 'listing' ? 'Listed' : 'Offer';
      dealId = uid('d');
      dispatch({ type: 'deal/add', deal: { id: dealId, pipeline, stage, contactId: c.id, name: f.name.trim(), price, commissionPct: Number(f.commissionPct) || 0, closeDate: dates.coe ? fromInputs(dates.coe, '12:00') : null, agentId: f.agentId, stageSince: now, created: now } });
      const personStage = { Pending: 'Under Contract', Listed: 'Active Listing', Offer: 'Writing Offers' }[stage];
      if (personStage && c.stage !== personStage) dispatch({ type: 'contact/update', id: c.id, patch: { stage: personStage } });
    } else if (dealId && dates.acceptance) {
      const d = s.deals.find((x) => x.id === dealId);
      if (d && d.stage !== 'Pending' && d.stage !== 'Closed') dispatch({ type: 'deal/update', id: dealId, patch: { stage: 'Pending', ...(dates.coe ? { closeDate: fromInputs(dates.coe, '12:00') } : {}), ...(price ? { price } : {}) } });
    }
    // Fill in the client's email/phone on their profile if they were missing or changed here.
    if (c) {
      const patch = {};
      if (f.email.trim() && f.email.trim() !== (c.emails?.[0]?.v || '')) patch.emails = [{ v: f.email.trim(), label: c.emails?.[0]?.label || 'Personal' }, ...(c.emails || []).slice(1)];
      const ph = f.phone.replace(/\D/g, '');
      if (ph && ph !== (c.phones?.[0]?.v || '')) patch.phones = [{ v: ph, label: c.phones?.[0]?.label || 'Mobile' }, ...(c.phones || []).slice(1)];
      if (Object.keys(patch).length) dispatch({ type: 'contact/update', id: c.id, patch });
    }
    const tx = {
      id: uid('tx'), type: f.type, side: type.side, name: f.name.trim(), contactId: f.contactId || null, dealId, agentId: f.agentId, status: 'Open',
      dates, parties, created: now, log: [],
      details: { price, mls: f.mls.trim(), earnest: num(f.earnest), commissionPct: f.commissionPct === '' ? null : Number(f.commissionPct), financing: FINANCED.includes(f.type) ? f.financing : '', notes: f.notes.trim() },
    };
    dispatch({ type: 'tx/save', tx, log: 'Transaction file opened', by: account?.name || null });
    toast('Transaction file opened'); onClose(); go('tx-' + tx.id);
  };

  const P = ({ grp, title }) => (
    <div className="txi-party">
      <div className="txi-ph">{title}</div>
      <input className="input sm" aria-label={title + ' name'} placeholder="Name" value={f[grp].name} onChange={setIn(grp, 'name')} />
      <input className="input sm" aria-label={title + ' company'} placeholder={grp === 'escrow' ? 'Title company' : grp === 'lender' ? 'Lender / company' : 'Brokerage'} value={f[grp].company} onChange={setIn(grp, 'company')} />
      <input className="input sm" aria-label={title + ' email'} placeholder="Email" type="email" value={f[grp].email} onChange={setIn(grp, 'email')} />
      <input className="input sm" aria-label={title + ' phone'} placeholder="Phone" type="tel" value={f[grp].phone} onChange={setIn(grp, 'phone')} />
    </div>
  );

  return (
    <Modal wide title={c ? `Start a transaction for ${fullName(c)}` : 'New transaction file'} icon="folder" onClose={onClose}
      footer={<><span className="dim grow" style={{ fontSize: 12.5 }}>{problems[0] || 'Only the address is required — fill in the rest now or later.'}</span><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" id="tx-open" disabled={!ok} onClick={save}>Open transaction</button></>}>
      <form className="txi" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <section>
          <h4><Icon name="home" size={14} />Property</h4>
          <div className="txi-grid">
            <Field label="Transaction type"><select id="tx-type" className="input" value={f.type} onChange={setType}>{types.map(([k, t]) => <option key={k} value={k}>{t.name}</option>)}</select></Field>
            <Field label="Property address"><input id="tx-name" className="input" value={f.name} onChange={set('name')} placeholder="1234 E Main St, Phoenix, AZ 85032" autoFocus /></Field>
            <Field label={PRICE_LABEL[f.type]}><input id="tx-price" className="input" inputMode="decimal" value={f.price} onChange={set('price')} placeholder="$" /></Field>
            <Field label={isRes ? 'MLS #' : 'Parcel / listing #'}><input id="tx-mls" className="input" value={f.mls} onChange={set('mls')} /></Field>
          </div>
        </section>

        <section>
          <h4><Icon name="user" size={14} />Client{f.co.name ? 's' : ''}</h4>
          <div className="txi-grid">
            <Field label="Client"><select id="tx-contact" className="input" value={f.contactId} onChange={(e) => { const nc = contactOf(s, e.target.value); setF({ ...f, contactId: e.target.value, email: nc?.emails?.[0]?.v || '', phone: nc?.phones?.[0]?.v ? phoneFmt(nc.phones[0].v) : '', dealId: nc ? 'new' : '' }); }}><option value="">None</option>{[...s.contacts].filter((x) => x.stage !== 'Trash').sort((a, b) => fullName(a).localeCompare(fullName(b))).map((x) => <option key={x.id} value={x.id}>{fullName(x)}</option>)}</select></Field>
            <Field label="Agent"><select id="tx-agent" className="input" value={f.agentId} onChange={set('agentId')}>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
            {c && <Field label="Client email"><input id="tx-email" className="input" type="email" value={f.email} onChange={set('email')} placeholder="Needed to send for signature" /></Field>}
            {c && <Field label="Client phone"><input id="tx-phone" className="input" type="tel" value={f.phone} onChange={set('phone')} /></Field>}
          </div>
          <div className="txi-co">
            <span className="txi-ph">{CO_ROLE[f.type]} (optional)</span>
            <input className="input sm" aria-label={CO_ROLE[f.type] + ' name'} placeholder="Name" value={f.co.name} onChange={setIn('co', 'name')} />
            <input className="input sm" aria-label={CO_ROLE[f.type] + ' email'} placeholder="Email" type="email" value={f.co.email} onChange={setIn('co', 'email')} />
            <input className="input sm" aria-label={CO_ROLE[f.type] + ' phone'} placeholder="Phone" type="tel" value={f.co.phone} onChange={setIn('co', 'phone')} />
          </div>
        </section>

        <section>
          <h4><Icon name="money" size={14} />Terms</h4>
          <div className="txi-grid">
            {f.type !== 'lease' && f.type !== 'comlease' && <Field label="Earnest money"><input id="tx-earnest" className="input" inputMode="decimal" value={f.earnest} onChange={set('earnest')} placeholder="$" /></Field>}
            <Field label="Commission %"><input id="tx-comm" className="input" inputMode="decimal" value={f.commissionPct} onChange={set('commissionPct')} /></Field>
            {FINANCED.includes(f.type) && <Field label="Financing"><select id="tx-fin" className="input" value={f.financing} onChange={set('financing')}><option value="">—</option>{['Conventional', 'FHA', 'VA', 'USDA', 'Cash', 'Seller carry', 'Other'].map((x) => <option key={x}>{x}</option>)}</select></Field>}
            <Field label="Deal pipeline"><select id="tx-deal" className="input" value={f.dealId} onChange={set('dealId')}>
              <option value="">Don’t link a deal</option>
              {canNewDeal && <option value="new">Create a new deal</option>}
              {contactDeals.map((d) => <option key={d.id} value={d.id}>Link: {d.name} ({d.stage})</option>)}
            </select></Field>
          </div>
        </section>

        <section>
          <h4><Icon name="cal" size={14} />Key dates</h4>
          <div className="txi-grid dates">
            {type.dates.map((k) => (
              <Field key={k} label={DATE_LABELS[k] + (filled.includes(k) ? ' · auto' : '')}><input type="date" className={'input' + (filled.includes(k) ? ' auto-filled' : '')} aria-label={DATE_LABELS[k]} value={f.dates[k] || ''} onChange={setDate(k)} /></Field>
            ))}
          </div>
          {filled.length > 0 && <div className="dim txi-note">Filled from the acceptance date using standard Arizona contract timelines. Check them against your contract.</div>}
        </section>

        <section>
          <h4><Icon name="people" size={14} />Parties</h4>
          <div className="txi-parties">
            {P({ grp: 'other', title: OTHER_AGENT[f.type] })}
            {P({ grp: 'escrow', title: 'Escrow / title' })}
            {FINANCED.includes(f.type) && f.financing !== 'Cash' && P({ grp: 'lender', title: 'Lender' })}
          </div>
        </section>

        <section>
          <h4><Icon name="note" size={14} />Notes</h4>
          <textarea id="tx-notes" className="input" value={f.notes} onChange={set('notes')} placeholder="Anything the file should know: concessions, home warranty, special terms…" />
          <div className="dim txi-note">The {type.name.toLowerCase()} checklist ({type.items.filter((i) => i.required).length} required documents) is added automatically, and each key date becomes a task for the agent.</div>
        </section>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/* ---------- transaction file ---------- */
export function TxPage({ tx }) {
  const { s, dispatch, toast, account } = useApp();
  const live = !!account;
  const type = TX_TYPES[tx.type];
  const docs = txDocs(s, tx.id);
  const p = txProgress(s, tx);
  const c = contactOf(s, tx.contactId);
  const save = (patch, log) => dispatch({ type: 'tx/save', tx: { ...tx, ...patch }, log, by: account?.name || null });
  const [delOpen, setDelOpen] = useState(false);
  const [sendRev, setSendRev] = useState(false);
  const envs = (s.envelopes || []).filter((e) => e.txId === tx.id);
  const locked = docs.some((d) => ['approved', 'rejected'].includes(d.status) || d.versions.some((v) => v.signed)) || envs.some((e) => e.status === 'completed');
  const meId = s.me;
  const canPurge = live && account && (account.role === 'owner' || (!locked && (account.role === 'lead' || tx.agentId === meId)));
  return (
    <div className="tx-page">
      {sendRev && <SendReviewModal tx={tx} docs={docs} onClose={() => setSendRev(false)} />}
      {delOpen && <DeleteTxModal tx={tx} docs={docs} envs={envs} locked={locked} onClose={() => setDelOpen(false)} />}
      <div className="tx-head panel">
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><a href={tx.status === 'Open' ? "#transactions-open" : "#transactions-closed"} className="dim back-link"><Icon name="back" size={13} />{tx.status === 'Open' ? 'Open files' : 'Closed & cancelled'}</a></div>
          <h1 className="tx-title">{tx.name}</h1>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className={'pill ' + (type?.side === 'com' ? '' : 'blue')}>{type?.name}</span>
            {c && <a href={'#person-' + c.id}>{fullName(c)}</a>}
            <span className="dim">· {userName(s, tx.agentId)}</span>
            <span className="dim">· opened {shortDate(tx.created)}</span>
            {canPurge && <button className="btn xs ghost danger del-tx" id="del-tx" onClick={() => setDelOpen(true)}><Icon name="trash" size={12} />Delete file</button>}
            {previewAllowed(account) && <button className="btn xs tx2-try" id="try-new-layout" onClick={() => setLayout('new')}>Try the new layout</button>}
          </div>
        </div>
        <div className="tx-prog">
          <div className="row" style={{ justifyContent: 'space-between' }}><span className="label">Required documents</span><b className="num">{p.approved}/{p.required}</b></div>
          <div className="bar"><i style={{ width: p.pct + '%', background: p.pct === 100 ? 'var(--good)' : undefined }} /></div>
          <div className="row" style={{ gap: 8 }}><span className="dim" style={{ fontSize: 12.5 }}>Status</span><ConfirmSelect id="tx-status" value={tx.status} onSave={(v) => { save({ status: v, closedAt: v === 'Open' ? null : iso(Date.now()) }, 'Status changed to ' + v); toast('Status updated'); }}>{['Open', 'Closed', 'Cancelled'].map((x) => <option key={x}>{x}</option>)}</ConfirmSelect></div>
        </div>
      </div>

      <div className="tx-grid">
        <div className="col">
          {!live && <div className="banner">Document uploads work on the live site at groundhq.app.</div>}
          <div className="panel">
            <div className="scard-h"><Icon name="tasks" size={15} /><span className="grow">Checklist</span>{p.complete ? <span className="pill xs good">File complete</span> : <span className="dim" style={{ fontWeight: 400, fontSize: 13 }}>{p.done} of {p.total} done · {p.waiting} waiting · {p.fix} need changes</span>}{live && docs.some((d) => d.versions?.length) && <button className="btn xs" id="send-review" style={{ marginLeft: 8 }} onClick={() => setSendRev(true)} title="Email documents to a broker who isn’t on Groundwork"><Icon name="mail" size={12} />Send for review</button>}</div>
            <div className="checklist">{type?.items.map((it) => <ChecklistRow key={it.key} tx={tx} item={it} doc={docs.find((d) => d.item === it.key)} live={live} save={save} />)}</div>
          </div>
          <div className="panel">
            <div className="scard-h"><Icon name="folder" size={15} /><span className="grow">Other documents</span></div>
            <div className="checklist">
              {docs.filter((d) => d.item === 'other' && d.versions.length).map((d) => <ChecklistRow key={d.id} tx={tx} item={{ key: 'other', name: d.name, required: false }} doc={d} live={live} save={save} />)}
              {live && <OtherUpload tx={tx} />}
            </div>
          </div>
          <div className="retention dim"><Icon name="lock" size={13} />A wrong file can be deleted while it's still waiting on review, and a whole transaction opened by mistake can be deleted from the top of the page. Real transaction records must be kept {RETENTION_YEARS} years after the transaction ends (Arizona).</div>
        </div>
        <div className="col">
          <EscrowCard tx={tx} docs={docs} save={save} />
          <OutsideReviews tx={tx} docs={docs} />
          <Signatures tx={tx} />
          <TxDetails tx={tx} save={save} />
          <KeyDates tx={tx} save={save} />
          <Parties tx={tx} save={save} />
          <TxHistory tx={tx} docs={docs} />
        </div>
      </div>
    </div>
  );
}

export function useUpload(tx) {
  const { dispatch, toast } = useApp();
  const [busy, setBusy] = useState(null);
  const upload = async (file, { item, docId, name }) => {
    const type = fileType(file);
    if (!type) { toast('Upload a PDF, image, Word or Excel file'); return; }
    setBusy(file.name);
    try {
      const post = async (path, body) => { const r = await fetch('/api/docs/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Upload failed. Try again.'); return d; };
      const u = await post('upload', { txId: tx.id, item, docId, fileName: file.name, size: file.size, type });
      const form = new FormData(); form.append('cacheControl', '3600'); form.append('', file);
      const put = await fetch(u.uploadUrl, { method: 'PUT', body: form, headers: { 'x-upsert': 'false' } });
      if (!put.ok) throw new Error('The file couldn’t be uploaded. Check your connection and try again.');
      const { doc } = await post('commit', { txId: tx.id, docId: u.docId, path: u.path, item, fileName: file.name, size: file.size, type, name });
      dispatch({ type: 'doc/merge', doc });
      toast('Uploaded — waiting on broker review');
    } catch (e) { toast(e.message); }
    setBusy(null);
  };
  return { upload, busy };
}

export function FilePick({ onFile, label, busy, primary }) {
  const ref = useRef(null);
  return (
    <>
      <button className={'btn sm' + (primary ? ' primary' : '')} disabled={!!busy} onClick={() => ref.current?.click()}><Icon name="upload" size={14} />{busy ? 'Uploading…' : label}</button>
      <input ref={ref} type="file" hidden accept=".pdf,.jpg,.jpeg,.png,.heic,.doc,.docx,.xls,.xlsx,.txt" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </>
  );
}

// Everything a checklist row can do (upload, review, delete, mark not needed), shared by both layouts.
export function useDocRow({ tx, item, doc, live, save }) {
  const { s, account, dispatch, toast } = useApp();
  const hasFile = !!doc?.versions.length;
  const [delAsk, setDelAsk] = useState(false);
  const lastV = hasFile ? doc.versions.at(-1) : null;
  const canDelete = live && account && hasFile && doc.status === 'submitted' && !lastV.signed && !(s.envelopes || []).some((e) => e.docId === doc.id && ['sent', 'finalizing'].includes(e.status)) && (account.role === 'owner' || account.role === 'lead' || lastV.by?.email === account.email);
  const delFile = async () => {
    try {
      const r = await fetch('/api/docs/remove', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ docId: doc.id, v: doc.versions.length - 1 }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Couldn’t delete the file.');
      dispatch({ type: 'doc/merge', doc: d.doc }); setDelAsk(false); toast('File deleted');
    } catch (e) { toast(e.message); }
  };
  const na = !hasFile && !item.required && item.key !== 'other' && (tx.na || []).includes(item.key);
  const setNa = (on) => { save({ na: on ? [...new Set([...(tx.na || []), item.key])] : (tx.na || []).filter((k) => k !== item.key) }, `${item.name} ${on ? 'marked not needed' : 'marked needed again'}`); toast(on ? 'Marked not needed' : 'Back on the checklist'); };
  const outFor = doc && (s.envelopes || []).find((e) => e.docId === doc.id && (e.status === 'sent' || e.status === 'finalizing'));
  const isOwner = !!account && canReview(account);
  const { upload, busy } = useUpload(tx);
  const [reviewing, setReviewing] = useState(null);
  const [note, setNote] = useState('');
  const [showVersions, setShowVersions] = useState(false);
  const status = na ? 'na' : hasFile ? doc.status : 'missing';
  const st = DOC_STATUS[status] || { label: 'Not needed', tone: '' };
  const v = doc?.versions.at(-1);
  const review = async (decision) => {
    try {
      const r = await fetch('/api/docs/review', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ docId: doc.id, decision, note }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Couldn’t save the review.');
      dispatch({ type: 'doc/merge', doc: d.doc }); setReviewing(null); setNote('');
      toast(decision === 'approved' ? 'Approved' : 'Sent back to the agent');
    } catch (e) { toast(e.message); }
  };
  const left = status === 'submitted' ? reviewDaysLeft(doc.submittedAt) : null;
  return { hasFile, delAsk, setDelAsk, lastV, canDelete, delFile, na, setNa, outFor, isOwner, upload, busy, reviewing, setReviewing, note, setNote, showVersions, setShowVersions, status, st, v, review, left };
}

function ChecklistRow({ tx, item, doc, live, save }) {
  const { hasFile, delAsk, setDelAsk, lastV, canDelete, delFile, na, setNa, outFor, isOwner, upload, busy, reviewing, setReviewing, note, setNote, showVersions, setShowVersions, status, st, v, review, left } = useDocRow({ tx, item, doc, live, save });
  return (
    <div className={'cl-row st-' + status}>
      {!item.required && item.key !== 'other' && !hasFile
        // "If applicable" items: tick the circle when the item doesn't apply, untick to put it back.
        ? <button type="button" className="cl-ic cl-toggle" role="checkbox" aria-checked={na} aria-label={(na ? 'Put back: ' : 'Mark not needed: ') + item.name} title={na ? 'Not needed — click to put it back on the checklist' : 'Doesn’t apply? Click to check it off'} onClick={() => setNa(!na)}>{na && <Icon name="check" size={13} stroke={3} />}</button>
        : <span className="cl-ic" aria-hidden="true">{status === 'approved' || status === 'na' ? <Icon name="check" size={13} stroke={3} /> : status === 'rejected' ? <Icon name="x" size={13} stroke={3} /> : status === 'submitted' ? <Icon name="clock" size={13} /> : null}</span>}
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="cl-name">{item.name}</span>
          {!item.required && item.key !== 'other' && !na && <span className="pill xs">If applicable</span>}
          <span className={'pill xs ' + st.tone}>{st.label}</span>
          {outFor && <span className="pill xs blue">Out for signature · {outFor.signers.filter((x) => x.status === 'signed').length}/{outFor.signers.length} signed</span>}
          {left != null && <span className={'when' + (left <= 2 ? ' late' : '')}>{left < 0 ? `review ${-left} business days overdue` : `${left} business days to review`}</span>}
        </div>
        {item.hint && status === 'missing' && <div className="sub-line">{item.hint}</div>}
        {v && (
          <div className="sub-line">
            {v.signed && <span className="pill xs good" style={{ marginRight: 6 }}>E-signed</span>}<a href={`/api/docs/file?docId=${doc.id}`} target="_blank" rel="noopener">{v.fileName}</a>{v.cert && <> · <a className="cert-link" href={`/api/docs/file?docId=${doc.id}&cert=1`} target="_blank" rel="noopener">Certificate</a></>} · {kb(v.size)} · {v.by?.name || v.by?.email} · {stamp(v.at)}
            {canDelete && !delAsk && <button className="icon-btn xs rm-btn" aria-label={'Delete ' + v.fileName} title="Wrong file? Delete it before it's reviewed" onClick={() => setDelAsk(true)}><Icon name="trash" size={12} /></button>}
            {doc.versions.length > 1 && <> · <button className="linkish" onClick={() => setShowVersions(!showVersions)}>{doc.versions.length} versions</button></>}
          </div>
        )}
        {delAsk && canDelete && (
          <div className="rm-confirm">
            <b>Delete “{lastV.fileName}”?</b> <span className="dim">It hasn’t been reviewed yet, so it’s removed for good{doc.versions.length > 1 ? ' and the previous version comes back' : ''}. The history notes that it was deleted.</span>
            <div className="row" style={{ gap: 6, marginTop: 8 }}><button className="btn sm danger" id="del-file" onClick={delFile}>Delete file</button><button className="btn sm ghost" onClick={() => setDelAsk(false)}>Cancel</button></div>
          </div>
        )}
        {showVersions && <div className="versions">{doc.versions.map((x, i) => <div key={i}><a href={`/api/docs/file?docId=${doc.id}&v=${i}`} target="_blank" rel="noopener">v{i + 1} · {x.fileName}</a>{x.cert && <> · <a href={`/api/docs/file?docId=${doc.id}&v=${i}&cert=1`} target="_blank" rel="noopener">Certificate</a></>} <span className="dim">· {stamp(x.at)}</span></div>).reverse()}</div>}
        {doc?.review && <div className={'review-note ' + doc.review.decision}><b>{doc.review.decision === 'approved' ? 'Approved' : 'Needs changes'}</b> by {doc.review.by?.name || doc.review.by?.email}{doc.review.by?.outside ? ' (outside review)' : ''} · {stamp(doc.review.at)}{doc.review.note && <div>{doc.review.note}</div>}</div>}
        {reviewing === 'rejected' && (
          <div className="col" style={{ gap: 6, marginTop: 8 }}>
            <textarea id={'note-' + item.key} className="input" placeholder="What needs to change? The agent gets this as a task." value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
            <div className="row" style={{ gap: 6 }}><button className="btn sm danger" disabled={!note.trim()} onClick={() => review('rejected')}>Send back</button><button className="btn sm ghost" onClick={() => { setReviewing(null); setNote(''); }}>Cancel</button></div>
          </div>
        )}
      </div>
      <div className="cl-actions">
        {live && isOwner && status === 'submitted' && !reviewing && <><button className="btn sm ok-btn" onClick={() => review('approved')}><Icon name="check" size={14} />Approve</button><button className="btn sm" onClick={() => setReviewing('rejected')}>Needs changes</button></>}
        {live && !na && <FilePick busy={busy} label={hasFile ? 'New version' : 'Upload'} onFile={(f) => upload(f, { item: item.key, docId: doc?.id, name: item.name })} />}
      </div>
    </div>
  );
}

export function OtherUpload({ tx }) {
  const { upload, busy } = useUpload(tx);
  const [name, setName] = useState('');
  return (
    <div className="cl-row other-add">
      <span className="cl-ic" aria-hidden="true"><Icon name="plus" size={13} /></span>
      <input id="other-name" className="input sm grow" placeholder="Document name (optional), e.g. Termite report" value={name} onChange={(e) => setName(e.target.value)} />
      <FilePick busy={busy} label="Upload" onFile={async (f) => { await upload(f, { item: 'other', name: name.trim() || f.name }); setName(''); }} />
    </div>
  );
}

export function DeleteTxModal({ tx, docs, envs, locked, onClose }) {
  const { s, dispatch, toast } = useApp();
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');
  const [withDeal, setWithDeal] = useState(false);
  const [busy, setBusy] = useState(false);
  const files = docs.reduce((n, d) => n + d.versions.length, 0);
  const deal = tx.dealId ? s.deals.find((d) => d.id === tx.dealId) : null;
  const go2 = async () => {
    setBusy(true);
    try {
      const r = await fetch('/api/docs/purge-tx', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ txId: tx.id, confirm: typed, reason: reason.trim(), deleteDeal: withDeal }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Couldn’t delete the file.');
      dispatch({ type: 'tx/purge', removed: d.removed, note: d.note });
      toast('Transaction file deleted'); onClose(); go('transactions');
    } catch (e) { toast(e.message); setBusy(false); }
  };
  return (
    <Modal title="Delete this transaction file?" icon="trash" onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn danger" id="del-tx-go" disabled={typed.trim().toLowerCase() !== 'delete' || busy} onClick={go2}>{busy ? 'Deleting…' : 'Delete file'}</button></>}>
      <div className="modal-b" style={{ display: 'block' }}>
        <p style={{ marginTop: 0 }}><b>{tx.name}</b> will be deleted for good, including:</p>
        <ul className="del-list">
          <li>{docs.length} checklist document{docs.length === 1 ? '' : 's'} and {files} uploaded file{files === 1 ? '' : 's'}</li>
          {envs.length > 0 && <li>{envs.length} signing request{envs.length === 1 ? '' : 's'}{envs.some((e) => e.status === 'sent') ? ' (open signing links stop working)' : ''}</li>}
          <li>Its key-date tasks</li>
        </ul>
        {locked && <div className="banner warn-banner" style={{ marginBottom: 10 }}>Some documents in this file were already reviewed or e-signed. Arizona requires keeping real transaction records for 5 years — only delete this if the file was opened by mistake or is a test.</div>}
        {deal && <label className="row" style={{ gap: 8, margin: '6px 0 10px' }}><input type="checkbox" checked={withDeal} onChange={(e) => setWithDeal(e.target.checked)} />Also delete the deal “{deal.name}” from the pipeline</label>}
        <Field label="Reason (optional, noted on the client’s timeline)" full><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. opened under the wrong client" /></Field>
        <Field label="Type DELETE to confirm" full><input id="del-tx-confirm" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus /></Field>
      </div>
    </Modal>
  );
}

export function TxDetails({ tx, save }) {
  const { s, toast } = useApp();
  const d = tx.details || {};
  const deal = tx.dealId ? s.deals.find((x) => x.id === tx.dealId) : null;
  const rows = [
    { k: 'price', label: PRICE_LABEL[tx.type] || 'Price', money: true },
    { k: 'mls', label: TX_TYPES[tx.type]?.side === 'res' ? 'MLS #' : 'Parcel / listing #' },
    ...(tx.type === 'lease' || tx.type === 'comlease' ? [] : [{ k: 'earnest', label: 'Earnest money', money: true }]),
    { k: 'commissionPct', label: 'Commission %', pct: true },
    ...(FINANCED.includes(tx.type) ? [{ k: 'financing', label: 'Financing', options: ['Conventional', 'FHA', 'VA', 'USDA', 'Cash', 'Seller carry', 'Other'] }] : []),
    { k: 'notes', label: 'Notes', multi: true },
  ];
  const put = (r, v) => {
    const val = r.money ? num(v) : r.pct ? (v === '' ? null : Number(v) || 0) : v.trim();
    save({ details: { ...d, [r.k]: val } }, `${r.label} ${val === null || val === '' ? 'cleared' : 'set to ' + (r.money ? moneyFull(val) : r.pct ? val + '%' : val)}`);
    toast('Saved');
  };
  const gci = d.price && d.commissionPct ? d.price * d.commissionPct / 100 : null;
  return (
    <div className="panel">
      <div className="scard-h"><Icon name="info" size={15} /><span className="grow">Details</span>{deal && <a className="dim" style={{ fontWeight: 400, fontSize: 12.5 }} href="#deals">Deal: {deal.stage}</a>}</div>
      <div className="kd-list">{rows.map((r) => <DetailRow key={r.k} r={r} value={d[r.k]} onSave={(v) => put(r, v)} />)}</div>
      {gci != null && <div className="scard-empty" style={{ fontSize: 12.5 }}>Estimated commission: <b>{moneyFull(gci)}</b></div>}
    </div>
  );
}

function DetailRow({ r, value, onSave }) {
  const shown = value == null || value === '' ? '' : r.money ? moneyFull(value) : r.pct ? value + '%' : String(value);
  const raw = value == null ? '' : String(value);
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(raw);
  React.useEffect(() => setV(raw), [raw]);
  const done = () => { onSave(v); setEdit(false); };
  const cancel = () => { setV(raw); setEdit(false); };
  return (
    <div className={'kd-row det-row' + (r.multi ? ' multi' : '')}>
      <span className="kd-label">{r.label}</span>
      {edit ? (
        <span className="det-edit">
          {r.options ? <select className="input sm" aria-label={r.label} value={v} onChange={(e) => setV(e.target.value)} autoFocus><option value="">—</option>{r.options.map((o) => <option key={o}>{o}</option>)}</select>
            : r.multi ? <textarea className="input sm" aria-label={r.label} value={v} onChange={(e) => setV(e.target.value)} autoFocus />
            : <input className="input sm" aria-label={r.label} value={v} inputMode={r.money || r.pct ? 'decimal' : undefined} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') cancel(); }} autoFocus />}
          <ConfirmButtons onSave={done} onCancel={cancel} />
        </span>
      ) : <button className={'det-val' + (shown ? '' : ' is-empty')} onClick={() => setEdit(true)}>{shown || 'Add'}</button>}
    </div>
  );
}

// Save one key date (filling Arizona contract defaults from the acceptance date).
export function saveTxDate(tx, save, toast, k, v) {
  const keys = TX_TYPES[tx.type]?.dates || [];
  {
    const dates = { ...(tx.dates || {}), [k]: v || undefined };
    const filled = [];
    // Arizona resale contract defaults; agents can change them.
    if (k === 'acceptance' && v && ['buyer', 'listing'].includes(tx.type)) {
      const plus = (n) => { const [y, m, d] = v.split('-').map(Number); return dateInput(new Date(y, m - 1, d + n)); };
      if (keys.includes('inspectionEnd') && !dates.inspectionEnd) { dates.inspectionEnd = plus(10); filled.push('inspection period (+10 days)'); }
      if (keys.includes('lsu') && !dates.lsu) { dates.lsu = plus(10); filled.push('LSU (+10 days)'); }
    }
    save({ dates }, `${DATE_LABELS[k]} ${v ? 'set to ' + shortDate(v + 'T12:00') : 'cleared'}`);
    toast(filled.length ? 'Saved — also filled ' + filled.join(' and ') + '. Check your contract.' : 'Date saved — reminder task updated');
  }
}

function KeyDates({ tx, save }) {
  const { toast } = useApp();
  const keys = TX_TYPES[tx.type]?.dates || [];
  const setDate = (k, v) => saveTxDate(tx, save, toast, k, v);
  return (
    <div className="panel">
      <div className="scard-h"><Icon name="cal" size={15} /><span className="grow">Key dates</span></div>
      <div className="kd-list">{keys.map((k) => <DateRow key={k} milestone={k === 'acceptance' || k === 'listed'} label={DATE_LABELS[k]} value={tx.dates?.[k] || ''} onSave={(v) => setDate(k, v)} />)}</div>
      <div className="scard-empty" style={{ fontSize: 12.5 }}>Each date becomes a task for the agent on that day.</div>
    </div>
  );
}

export function DateRow({ label, value, onSave, milestone }) {
  const [v, setV] = useState(value);
  React.useEffect(() => setV(value), [value]);
  const dirty = v !== value;
  const n = value ? dayDiff(value + 'T12:00') : null;
  return (
    <div className="kd-row">
      <span className="kd-label">{label}</span>
      <input type="date" className={'input sm' + (dirty ? ' dirty' : '')} value={v} onChange={(e) => setV(e.target.value)} aria-label={label} onKeyDown={(e) => { if (e.key === 'Enter' && dirty) onSave(v); if (e.key === 'Escape') setV(value); }} />
      {dirty ? <ConfirmButtons onSave={() => onSave(v)} onCancel={() => setV(value)} /> : <span className={'kd-rel' + (n != null && n >= 0 && n <= 3 && !milestone ? ' soon' : n != null && n < 0 && !milestone ? ' past' : '')}>{value ? relDays(value) : ''}</span>}
    </div>
  );
}

const BLANK_PARTY = { role: 'Escrow officer', name: '', company: '', phone: '', email: '' };
const badEmail = (e) => !!e.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
const cleanParty = (f) => ({ ...f, name: f.name.trim(), company: f.company.trim(), phone: f.phone.trim(), email: f.email.trim() });
// What changed on a party, for the transaction history.
const partyChanges = (a, b) => [['role', 'role'], ['name', 'name'], ['company', 'company'], ['phone', 'phone'], ['email', 'email']]
  .filter(([k]) => (a[k] || '') !== (b[k] || '')).map(([k, label]) => `${label} ${a[k] ? `${a[k]} → ` : ''}${b[k] || '(removed)'}`).join(', ');

export function PartyForm({ initial = BLANK_PARTY, roles = PARTY_ROLES, onSave, onCancel, idp = 'pt' }) {
  const [f, setF] = useState({ ...BLANK_PARTY, ...initial });
  const ok = f.name.trim() && !badEmail(f.email);
  const save = () => ok && onSave(cleanParty(f));
  return (
    <div className="party-form" onKeyDown={(e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') save(); if (e.key === 'Escape') onCancel(); }}>
      <select id={idp + '-role'} className="input sm" aria-label="Role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{[...new Set([...roles, f.role])].map((r) => <option key={r}>{r}</option>)}</select>
      <input id={idp + '-name'} className="input sm" placeholder="Name" aria-label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
      <input id={idp + '-company'} className="input sm" placeholder="Company" aria-label="Company" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
      <input id={idp + '-phone'} className="input sm" placeholder="Phone" aria-label="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      <input id={idp + '-email'} className={'input sm' + (badEmail(f.email) ? ' bad' : '')} type="email" placeholder="Email" aria-label="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      {badEmail(f.email) && <div className="err-line party-err">That email doesn’t look right.</div>}
      <ConfirmButtons onSave={save} onCancel={onCancel} disabled={!ok} />
    </div>
  );
}

// Save an edit to one party (by its position), logging what changed.
export function editParty(tx, save, i, next) {
  const parties = tx.parties || [], prev = parties[i];
  const what = partyChanges(prev, next);
  if (!what) return false;
  save({ parties: parties.map((p, j) => (j === i ? { ...p, ...next } : p)) }, `Updated ${next.role.toLowerCase()} ${next.name}: ${what}`);
  return true;
}

export function Parties({ tx, save }) {
  const { toast } = useApp();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null); // index
  const parties = tx.parties || [];
  const add = (p) => { save({ parties: [...parties, p] }, `Added ${p.role.toLowerCase()}: ${p.name}`); setAdding(false); toast('Added'); };
  const update = (i, p) => { if (editParty(tx, save, i, p)) toast('Saved'); setEditing(null); };
  return (
    <div className="panel" id="parties">
      <div className="scard-h"><Icon name="people" size={15} /><span className="grow">Parties</span><button className="round-add" onClick={() => { setAdding(true); setEditing(null); }} aria-label="Add party"><Icon name="plus" size={14} stroke={2.4} /></button></div>
      {parties.length ? <div className="list">{parties.map((x, i) => editing === i ? (
        <div className="li tight party-editing" key={i}><PartyForm idp={'pe' + i} initial={x} onSave={(p) => update(i, p)} onCancel={() => setEditing(null)} /></div>
      ) : (
        <div className="li tight" key={i}>
          <div className="grow" style={{ minWidth: 0 }}><div className="ellipsis"><b style={{ fontWeight: 600 }}>{x.name}</b>{x.company && <span className="dim"> · {x.company}</span>}</div><div className="sub-line">{x.role}{x.phone && ' · '}{x.phone && <a href={'tel:' + x.phone}>{x.phone}</a>}{x.email && ' · '}{x.email && <a href={'mailto:' + x.email}>{x.email}</a>}</div></div>
          <button className="icon-btn xs" id={'party-edit-' + i} aria-label={'Edit ' + x.name} title="Edit" onClick={() => { setEditing(i); setAdding(false); }}><Icon name="edit" size={12} /></button>
          <button className="icon-btn xs" aria-label={'Remove ' + x.name} title="Remove" onClick={() => save({ parties: parties.filter((_, j) => j !== i) }, `Removed ${x.role.toLowerCase()}: ${x.name}`)}><Icon name="x" size={12} /></button>
        </div>
      ))}</div> : !adding && <div className="scard-empty">No parties yet — add escrow, lender and the other agent.</div>}
      {adding && <PartyForm onSave={add} onCancel={() => setAdding(false)} />}
    </div>
  );
}

export function TxHistory({ tx, docs }) {
  const events = [
    ...(tx.log || []).map((l) => ({ at: l.at, who: l.by, text: l.text })),
    ...docs.flatMap((d) => d.history.map((h) => ({ at: h.at, who: h.by?.name || h.by?.email, text: `${{ uploaded: 'Uploaded', approved: 'Approved', rejected: 'Sent back', 'sent for signature': 'Sent for signature:', signed: 'E-signed:', removed: 'Deleted a file from' }[h.action] || h.action} ${d.name}${h.note && h.action !== 'uploaded' ? ' — ' + h.note : ''}` }))),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <div className="panel">
      <div className="scard-h"><Icon name="list" size={15} /><span className="grow">History</span></div>
      {events.length ? <div className="list">{events.slice(0, 40).map((e, i) => (
        <div className="li tight hist" key={i}><div className="grow"><div>{e.text}</div><div className="sub-line">{e.who ? e.who + ' · ' : ''}{stamp(e.at)}</div></div></div>
      ))}</div> : <div className="scard-empty">No history yet</div>}
    </div>
  );
}
