import { useApp, go, contactOf, allDeals } from './ctx.js';
import { Icon, Modal, Field } from './ui.jsx';
import { STAGES, SOURCES, TASK_TYPES, APPT_TYPES, PIPELINES, uid, iso, num, fullName, dateInput, timeInput, fromInputs, at, daysFrom, money, moneyFull, shortDate } from './lib.js';

const { useState } = React;
const byName = (s) => [...s.contacts].filter((c) => c.stage !== 'Trash').sort((a, b) => fullName(a).localeCompare(fullName(b)));

export function PersonModal({ edit, onClose }) {
  return edit ? <EditPersonModal edit={edit} onClose={onClose} /> : <AddPersonModal onClose={onClose} />;
}

// Quick add, like Follow Up Boss: the basics now, everything else on their profile.
function AddPersonModal({ onClose }) {
  const { s, dispatch, toast, sides: mySides = ['res', 'com'] } = useApp();
  const [f, setF] = useState({ first: '', last: '', email: '', phone: '', source: '', sides: mySides.includes('res') ? ['res'] : ['com'] });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ok = (f.first.trim() || f.last.trim()) && (f.phone.trim() || f.email.trim());
  const save = () => {
    if (!ok) return;
    const source = f.source || 'Other';
    const rule = s.leadFlow.find((r) => r.source === source);
    const contact = {
      id: uid('c'), first: f.first.trim(), last: f.last.trim(), stage: 'Lead', source, agentId: rule?.agentId || s.me,
      phones: f.phone.trim() ? [{ v: f.phone.replace(/\D/g, ''), label: 'Mobile' }] : [], emails: f.email.trim() ? [{ v: f.email.trim(), label: 'Personal' }] : [],
      address: '', lender: '', timeframe: '', priceMin: null, priceMax: null, tags: [], background: '', details: {}, sides: f.sides,
      created: iso(Date.now()), lastComm: null,
    };
    dispatch({ type: 'contact/add', contact, planId: rule?.planId || null });
    toast(rule?.planId ? 'Added — action plan started' : 'Added — fill in their details'); onClose(); go('person-' + contact.id);
  };
  const both = mySides.length === 2;
  return (
    <Modal title="Add Person" icon="user" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={!ok}>Add person</button></>}>
      <form className="modal-b quick" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <input id="p-first" className="input lg" placeholder="First Name" aria-label="First name" value={f.first} onChange={set('first')} autoFocus />
        <input id="p-last" className="input lg" placeholder="Last Name" aria-label="Last name" value={f.last} onChange={set('last')} />
        <input id="p-email" className="input lg" type="email" placeholder="Email" aria-label="Email" value={f.email} onChange={set('email')} />
        <input id="p-phone" className="input lg" inputMode="tel" placeholder="Phone" aria-label="Phone" value={f.phone} onChange={set('phone')} />
        <select id="p-source" className={'input lg' + (f.source ? '' : ' placeholder')} aria-label="Lead source" value={f.source} onChange={set('source')}>
          <option value="">Select a lead source</option>{[...SOURCES, 'Other'].filter((x) => x !== 'Import').map((x) => <option key={x}>{x}</option>)}
        </select>
        {both ? (
          <div className="side-choice" role="group" aria-label="Client type">
            {[['res', 'Residential'], ['com', 'Commercial']].map(([k, l]) => {
              const on = f.sides.includes(k);
              return <button type="button" key={k} id={'p-side-' + k} className={'side-tag' + (on ? ' on' : '')} aria-pressed={on} onClick={() => { const next = on ? f.sides.filter((x) => x !== k) : [...f.sides, k]; if (next.length) setF({ ...f, sides: ['res', 'com'].filter((x) => next.includes(x)) }); }}>{on && <Icon name="check" size={12} stroke={2.5} />}{l}</button>;
            })}
          </div>
        ) : <span />}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function EditPersonModal({ edit, onClose }) {
  const { dispatch, toast } = useApp();
  const [f, setF] = useState({ first: edit.first, last: edit.last });
  const save = () => { if (!(f.first.trim() || f.last.trim())) return; dispatch({ type: 'contact/update', id: edit.id, patch: { first: f.first.trim(), last: f.last.trim() } }); toast('Saved'); onClose(); };
  return (
    <Modal title="Edit name" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
      <form className="modal-b quick" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <input id="e-first" className="input lg" placeholder="First Name" aria-label="First name" value={f.first} onChange={(e) => setF({ ...f, first: e.target.value })} autoFocus />
        <input id="e-last" className="input lg" placeholder="Last Name" aria-label="Last name" value={f.last} onChange={(e) => setF({ ...f, last: e.target.value })} />
        <div className="full dim" style={{ fontSize: 12.5 }}>Everything else is edited right on their profile. Click any detail to change it.</div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export function DealModal({ deal, contactId, pipeline, onClose }) {
  const { s, dispatch, toast, open } = useApp();
  const [f, setF] = useState(() => deal
    ? { ...deal, price: deal.price ?? '', commissionPct: deal.commissionPct ?? '', closeDate: deal.closeDate ? dateInput(deal.closeDate) : '' }
    : { pipeline: pipeline || 'buyers', stage: PIPELINES[pipeline || 'buyers'].stages[0], contactId: contactId || '', name: '', price: '', commissionPct: 2.5, closeDate: '', agentId: (contactId && contactOf(s, contactId)?.agentId) || s.me });
  const [del, setDel] = useState(false);
  const set = (k) => (e) => {
    const v = e.target.value;
    if (k === 'pipeline') setF({ ...f, pipeline: v, stage: PIPELINES[v].stages[0] });
    else setF({ ...f, [k]: v });
  };
  const c = contactOf(s, f.contactId);
  // With a transaction file, price, commission and close date live in the file (one place to edit).
  const tx = deal ? (s.transactions || []).find((x) => x.dealId === deal.id && x.status !== 'Cancelled') : null;
  const live = tx && allDeals(s).find((x) => x.id === deal.id);
  const ok = f.contactId && (f.name.trim() || c);
  const gci = (num(f.price) || 0) * (Number(f.commissionPct) || 0) / 100;
  const save = () => {
    if (!ok) return;
    const data = { pipeline: f.pipeline, stage: f.stage, contactId: f.contactId, name: f.name.trim() || `${c.last || c.first} — ${PIPELINES[f.pipeline].name === 'Buyers' ? 'purchase' : 'listing'}`, price: num(f.price), commissionPct: Number(f.commissionPct) || 0, closeDate: f.closeDate ? fromInputs(f.closeDate, '12:00') : null, agentId: f.agentId };
    if (tx) { delete data.price; delete data.commissionPct; delete data.closeDate; if (live.fromTx) delete data.stage; }
    if (deal) dispatch({ type: 'deal/update', id: deal.id, patch: data });
    else dispatch({ type: 'deal/add', deal: { id: uid('d'), ...data, stageSince: iso(Date.now()), created: iso(Date.now()) } });
    toast(deal ? 'Deal saved' : 'Deal added'); onClose();
  };
  return (
    <Modal title={deal ? deal.name : 'Add deal'} onClose={onClose}
      footer={<>
        {deal && (del
          ? <span className="left row"><button className="btn sm danger" onClick={() => { dispatch({ type: 'deal/delete', id: deal.id }); toast('Deal deleted'); onClose(); }}>Delete deal</button><button className="btn sm ghost" onClick={() => setDel(false)}>Keep</button></span>
          : <button className="btn ghost left" onClick={() => setDel(true)} aria-label="Delete deal"><Icon name="trash" /></button>)}
        {deal && c && <a className="btn ghost" href={'#person-' + c.id} onClick={onClose}>Open person</a>}
        {deal && (() => { const t = (s.transactions || []).find((x) => x.dealId === deal.id); return t
          ? <a className="btn ghost" href={'#tx-' + t.id} onClick={onClose}><Icon name="folder" size={14} />Transaction file</a>
          : <button className="btn ghost" onClick={() => { onClose(); setTimeout(() => open({ kind: 'tx', deal }), 0); }}><Icon name="folder" size={14} />Start transaction file</button>; })()}
        <button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={!ok}>Save</button>
      </>}>
      <form className="modal-b" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Person" full><select id="d-contact" className="input" value={f.contactId} onChange={set('contactId')}><option value="">Choose…</option>{byName(s).map((x) => <option key={x.id} value={x.id}>{fullName(x)}</option>)}</select></Field>
        <Field label="Deal name / address" full><input id="d-name" className="input" value={f.name} onChange={set('name')} placeholder="1234 E Main St" /></Field>
        <Field label="Pipeline"><select id="d-pipe" className="input" value={f.pipeline} onChange={set('pipeline')}>{Object.entries(PIPELINES).map(([k, p]) => <option key={k} value={k}>{p.name}</option>)}</select></Field>
        {tx && live.fromTx
          ? <Field label="Stage"><div className="input ro">{live.stage} <span className="dim">· set by the file</span></div></Field>
          : <Field label="Stage"><select id="d-stage" className="input" value={f.stage} onChange={set('stage')}>{PIPELINES[f.pipeline].stages.filter((x) => !tx || (x !== 'Pending' && x !== 'Closed')).map((x) => <option key={x}>{x}</option>)}</select></Field>}
        {tx ? (<>
          <div className="field full tx-figures">
            <span>From the transaction file</span>
            <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
              <div><div className="dim">Price</div><b>{live.price ? moneyFull(live.price) : '—'}</b></div>
              <div><div className="dim">Commission</div><b>{live.commissionPct != null ? live.commissionPct + '%' : '—'}</b></div>
              <div><div className="dim">GCI</div><b>{moneyFull((live.price || 0) * (live.commissionPct || 0) / 100)}</b></div>
              <div><div className="dim">{live.stage === 'Closed' ? 'Closed on' : 'Close of escrow'}</div><b>{live.closeDate ? shortDate(live.closeDate) : '—'}</b></div>
              <span className="grow" /><a className="btn sm" href={'#tx-' + tx.id} onClick={onClose}><Icon name="edit" size={13} />Edit in file</a>
            </div>
          </div>
        </>) : (<>
        <Field label="Price"><input id="d-price" className="input" inputMode="numeric" value={f.price} onChange={set('price')} placeholder="450000" /></Field>
        <Field label={`Commission % (GCI ${money(gci)})`}><input id="d-pct" className="input" inputMode="decimal" value={f.commissionPct} onChange={set('commissionPct')} /></Field>
        <Field label={f.stage === 'Closed' ? 'Closed on' : 'Projected close'}><input id="d-close" className="input" type="date" value={f.closeDate} onChange={set('closeDate')} /></Field>
        </>)}
        <Field label="Agent"><select id="d-agent" className="input" value={f.agentId} onChange={set('agentId')}>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export function TaskModal({ task, contactId, onClose }) {
  const { s, dispatch, toast } = useApp();
  const [f, setF] = useState(() => task
    ? { ...task, date: dateInput(task.due), time: timeInput(task.due), body: task.body || '' }
    : { title: '', type: 'Call', date: dateInput(Date.now()), time: '09:00', contactId: contactId || '', agentId: (contactId && contactOf(s, contactId)?.agentId) || s.me, body: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = () => {
    if (!f.title.trim()) return;
    dispatch({ type: 'task/save', task: { ...(task || {}), id: task ? task.id : uid('t'), done: task ? task.done : false, title: f.title.trim(), type: f.type, due: fromInputs(f.date, f.time), contactId: f.contactId || null, agentId: f.agentId, body: f.body } });
    toast(task ? 'Task saved' : 'Task added'); onClose();
  };
  const quick = [['Today', 0], ['Tomorrow', 1], ['3 days', 3], ['1 week', 7], ['30 days', 30]];
  return (
    <Modal title={task ? 'Edit task' : 'Add task'} onClose={onClose}
      footer={<>{task && <button className="btn ghost left danger" onClick={() => { dispatch({ type: 'task/delete', id: task.id }); toast('Task deleted'); onClose(); }}><Icon name="trash" />Delete</button>}<button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={!f.title.trim()}>Save</button></>}>
      <form className="modal-b" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Task" full><input id="t-title" className="input" value={f.title} onChange={set('title')} autoFocus placeholder="Call about pre-approval" /></Field>
        <Field label="Type"><select id="t-type" className="input" value={f.type} onChange={set('type')}>{TASK_TYPES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Assigned to"><select id="t-agent" className="input" value={f.agentId} onChange={set('agentId')}>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
        <Field label="Due date"><input id="t-date" className="input" type="date" value={f.date} onChange={set('date')} /></Field>
        <Field label="Time"><input id="t-time" className="input" type="time" value={f.time} onChange={set('time')} /></Field>
        <div className="full chips">{quick.map(([l, n]) => <button type="button" key={l} className={'chip' + (f.date === dateInput(daysFrom(n)) ? ' on' : '')} onClick={() => setF({ ...f, date: dateInput(daysFrom(n)) })}>{l}</button>)}</div>
        <Field label="Person" full><select id="t-contact" className="input" value={f.contactId || ''} onChange={set('contactId')}><option value="">No one</option>{byName(s).map((x) => <option key={x.id} value={x.id}>{fullName(x)}</option>)}</select></Field>
        {(f.type === 'Text' || f.type === 'Email') && <Field label="Message (logged when you complete the task)" full><textarea id="t-body" className="input" value={f.body} onChange={set('body')} /></Field>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export function ApptModal({ appt, contactId, date, onClose }) {
  const { s, dispatch, toast } = useApp();
  const [f, setF] = useState(() => appt
    ? { ...appt, date: dateInput(appt.start), time: timeInput(appt.start) }
    : { title: '', type: 'Showing', date: dateInput(date || at(1, 10)), time: '10:00', mins: 60, location: '', contactId: contactId || '', agentId: s.me });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const c = contactOf(s, f.contactId);
  const save = () => {
    const title = f.title.trim() || `${f.type}${c ? ' — ' + fullName(c) : ''}`;
    dispatch({ type: 'appt/save', appt: { id: appt ? appt.id : uid('ap'), title, type: f.type, start: fromInputs(f.date, f.time), mins: Number(f.mins) || 60, location: f.location, contactId: f.contactId || null, agentId: f.agentId } });
    toast(appt ? 'Appointment saved' : 'Appointment set'); onClose();
  };
  return (
    <Modal title={appt ? 'Edit appointment' : 'New appointment'} onClose={onClose}
      footer={<>{appt && <button className="btn ghost left danger" onClick={() => { dispatch({ type: 'appt/delete', id: appt.id }); toast('Appointment deleted'); onClose(); }}><Icon name="trash" />Delete</button>}<button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
      <form className="modal-b" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Type"><select id="ap-type" className="input" value={f.type} onChange={set('type')}>{APPT_TYPES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Title (optional)"><input id="ap-title" className="input" value={f.title} onChange={set('title')} placeholder={f.type} /></Field>
        <Field label="Date"><input id="ap-date" className="input" type="date" value={f.date} onChange={set('date')} /></Field>
        <Field label="Time"><input id="ap-time" className="input" type="time" value={f.time} onChange={set('time')} /></Field>
        <Field label="Length"><select id="ap-mins" className="input" value={f.mins} onChange={set('mins')}>{[30, 45, 60, 90, 120, 180].map((m) => <option key={m} value={m}>{m < 60 ? m + ' min' : m / 60 + ' hr'}</option>)}</select></Field>
        <Field label="Agent"><select id="ap-agent" className="input" value={f.agentId} onChange={set('agentId')}>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
        <Field label="Location" full><input id="ap-loc" className="input" value={f.location} onChange={set('location')} placeholder="Address, office or Zoom" /></Field>
        <Field label="Person" full><select id="ap-contact" className="input" value={f.contactId || ''} onChange={set('contactId')}><option value="">No one</option>{byName(s).map((x) => <option key={x.id} value={x.id}>{fullName(x)}</option>)}</select></Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
