import { useApp, go, contactOf } from './ctx.js';
import { Icon, Modal, Field } from './ui.jsx';
import { STAGES, SOURCES, TASK_TYPES, APPT_TYPES, PIPELINES, uid, iso, num, fullName, dateInput, timeInput, fromInputs, at, daysFrom, money } from './lib.js';

const { useState } = React;
const byName = (s) => [...s.contacts].filter((c) => c.stage !== 'Trash').sort((a, b) => fullName(a).localeCompare(fullName(b)));

export function PersonModal({ edit, onClose }) {
  const { s, dispatch, toast, sides: mySides = ['res', 'com'] } = useApp();
  const ruleFor = (src) => s.leadFlow.find((r) => r.source === src);
  const [f, setF] = useState(() => edit
    ? { first: edit.first, last: edit.last, phone: edit.phones[0]?.v || '', phone2: edit.phones[1]?.v || '', email: edit.emails[0]?.v || '', stage: edit.stage, source: edit.source, agentId: edit.agentId, priceMin: edit.priceMin || '', priceMax: edit.priceMax || '', timeframe: edit.timeframe, lender: edit.lender, address: edit.address, tags: edit.tags.join(', '), sides: edit.sides }
    : { first: '', last: '', phone: '', phone2: '', email: '', stage: 'Lead', source: 'Website', agentId: ruleFor('Website')?.agentId || s.me, planId: ruleFor('Website')?.planId || '', priceMin: '', priceMax: '', timeframe: '', lender: '', address: '', tags: '', note: '', sides: mySides.includes('res') ? ['res'] : ['com'] });
  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (k === 'source' && !edit) { const r = ruleFor(v); setF({ ...f, source: v, agentId: r?.agentId || s.me, planId: r?.planId || '' }); return; }
    setF({ ...f, [k]: v });
  };
  const ok = (f.first.trim() || f.last.trim()) && (f.phone.trim() || f.email.trim());
  const save = () => {
    if (!ok) return;
    const data = {
      first: f.first.trim(), last: f.last.trim(), stage: f.stage, source: f.source, agentId: f.agentId,
      phones: [f.phone, f.phone2].filter((p) => p.trim()).map((p, i) => ({ v: p.replace(/\D/g, ''), label: i ? 'Other' : 'Mobile' })),
      emails: f.email.trim() ? [{ v: f.email.trim(), label: 'Personal' }] : [],
      priceMin: num(f.priceMin), priceMax: num(f.priceMax), timeframe: f.timeframe, lender: f.lender.trim(), address: f.address.trim(),
      tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean), sides: f.sides,
    };
    if (edit) { dispatch({ type: 'contact/update', id: edit.id, patch: data }); toast('Saved'); onClose(); return; }
    const contact = { id: uid('c'), ...data, background: '', created: iso(Date.now()), lastComm: null };
    dispatch({ type: 'contact/add', contact, planId: f.planId || null, note: f.note.trim() });
    toast(f.planId ? 'Added — action plan started' : 'Added — first call task created'); onClose(); go('person-' + contact.id);
  };
  return (
    <Modal wide title={edit ? 'Edit person' : 'Add person'} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={!ok}>{edit ? 'Save' : 'Add person'}</button></>}>
      <form className="modal-b three" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="First name"><input id="p-first" className="input" value={f.first} onChange={set('first')} autoFocus /></Field>
        <Field label="Last name"><input id="p-last" className="input" value={f.last} onChange={set('last')} /></Field>
        <Field label="Stage"><select id="p-stage" className="input" value={f.stage} onChange={set('stage')}>{STAGES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Mobile phone"><input id="p-phone" className="input" inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Other phone"><input id="p-phone2" className="input" inputMode="tel" value={f.phone2} onChange={set('phone2')} /></Field>
        <Field label="Email"><input id="p-email" className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Lead source"><select id="p-source" className="input" value={f.source} onChange={set('source')}>{SOURCES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Assigned to"><select id="p-agent" className="input" value={f.agentId} onChange={set('agentId')}>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
        {!edit ? <Field label="Action plan"><select id="p-plan" className="input" value={f.planId} onChange={set('planId')}><option value="">None</option>{s.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field> : <Field label="Timeframe"><input id="p-time" className="input" value={f.timeframe} onChange={set('timeframe')} placeholder="0–3 months" /></Field>}
        <Field label="Price min"><input id="p-pmin" className="input" inputMode="numeric" value={f.priceMin} onChange={set('priceMin')} placeholder="400000" /></Field>
        <Field label="Price max"><input id="p-pmax" className="input" inputMode="numeric" value={f.priceMax} onChange={set('priceMax')} placeholder="500000" /></Field>
        {!edit ? <Field label="Timeframe"><input id="p-time" className="input" value={f.timeframe} onChange={set('timeframe')} placeholder="0–3 months" /></Field> : <Field label="Lender"><input id="p-lender" className="input" value={f.lender} onChange={set('lender')} /></Field>}
        <Field label="Address" full><input id="p-address" className="input" value={f.address} onChange={set('address')} placeholder="Current address or property" /></Field>
        <Field label="Tags (comma separated)" full><input id="p-tags" className="input" value={f.tags} onChange={set('tags')} placeholder="Pre-approved, VA loan" /></Field>
        {!edit && <Field label="Note" full><textarea id="p-note" className="input" value={f.note} onChange={set('note')} placeholder="How they found you, timing, motivation…" /></Field>}
        <div className="full row" style={{ gap: 14, color: 'var(--muted)', flexWrap: 'wrap' }}>
          <span>Client type</span>
          {[['res', 'Residential'], ['com', 'Commercial']].map(([k, l]) => {
            const locked = !mySides.includes(k);
            const on = f.sides.includes(k);
            return <label key={k} className="row" style={{ gap: 6, opacity: locked ? 0.5 : 1 }} title={locked ? 'You don\u2019t have access to this side' : ''}><input id={'p-side-' + k} type="checkbox" checked={on} disabled={locked || (on && f.sides.length === 1)} onChange={() => setF({ ...f, sides: ['res', 'com'].filter((x) => (x === k ? !on : f.sides.includes(x))) })} />{l}</label>;
          })}
        </div>
        {!ok && <div className="full dim" style={{ fontSize: 12.5 }}>Add a name and a phone or email.</div>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export function DealModal({ deal, contactId, pipeline, onClose }) {
  const { s, dispatch, toast } = useApp();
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
  const ok = f.contactId && (f.name.trim() || c);
  const gci = (num(f.price) || 0) * (Number(f.commissionPct) || 0) / 100;
  const save = () => {
    if (!ok) return;
    const data = { pipeline: f.pipeline, stage: f.stage, contactId: f.contactId, name: f.name.trim() || `${c.last || c.first} — ${PIPELINES[f.pipeline].name === 'Buyers' ? 'purchase' : 'listing'}`, price: num(f.price), commissionPct: Number(f.commissionPct) || 0, closeDate: f.closeDate ? fromInputs(f.closeDate, '12:00') : null, agentId: f.agentId };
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
        <button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={!ok}>Save</button>
      </>}>
      <form className="modal-b" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Person" full><select id="d-contact" className="input" value={f.contactId} onChange={set('contactId')}><option value="">Choose…</option>{byName(s).map((x) => <option key={x.id} value={x.id}>{fullName(x)}</option>)}</select></Field>
        <Field label="Deal name / address" full><input id="d-name" className="input" value={f.name} onChange={set('name')} placeholder="1234 E Main St" /></Field>
        <Field label="Pipeline"><select id="d-pipe" className="input" value={f.pipeline} onChange={set('pipeline')}>{Object.entries(PIPELINES).map(([k, p]) => <option key={k} value={k}>{p.name}</option>)}</select></Field>
        <Field label="Stage"><select id="d-stage" className="input" value={f.stage} onChange={set('stage')}>{PIPELINES[f.pipeline].stages.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Price"><input id="d-price" className="input" inputMode="numeric" value={f.price} onChange={set('price')} placeholder="450000" /></Field>
        <Field label={`Commission % (GCI ${money(gci)})`}><input id="d-pct" className="input" inputMode="decimal" value={f.commissionPct} onChange={set('commissionPct')} /></Field>
        <Field label={f.stage === 'Closed' ? 'Closed on' : 'Projected close'}><input id="d-close" className="input" type="date" value={f.closeDate} onChange={set('closeDate')} /></Field>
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
