// Platform: requests from the public home page, and the companies on Groundwork.
// Shows account facts only. There is deliberately no way from here into a company's data.
import { useApp } from './ctx.js';
import { Icon, Modal, Field } from './ui.jsx';
import { api } from './account.jsx';
import { PLANS, planById, monthly, extraOf } from './plans.js';

const { useState, useEffect, useCallback } = React;

const when = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
const ago = (iso) => { if (!iso) return 'Never'; const d = Math.round((Date.now() - new Date(iso)) / 864e5); return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 30 ? d + ' days ago' : when(iso); };
const REQ_STATUS = { new: 'New', contacted: 'Contacted', approved: 'Account made', declined: 'Declined' };

export function Platform() {
  const { account, toast } = useApp();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [create, setCreate] = useState(null); // prefill object or null
  const [del, setDel] = useState(null);
  const [made, setMade] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const load = useCallback(() => api('platform').then(setD).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  if (!account?.platform) return <div className="panel empty">Only Groundwork’s platform admins can open this page.</div>;
  if (err) return <div className="panel empty">{err}</div>;
  if (!d) return <div className="panel empty">Loading…</div>;

  const act = async (path, body, msg) => { try { const r = await api(path, body); if (msg) toast(msg); await load(); return r; } catch (e) { toast(e.message); return null; } };
  const open = d.requests.filter((r) => r.status === 'new' || r.status === 'contacted');
  const done = d.requests.filter((r) => !(r.status === 'new' || r.status === 'contacted'));
  const companies = d.companies;

  return (
    <div className="plat">
      <div className="list-title"><h1>Platform</h1><span className="dim">{companies.length} {companies.length === 1 ? 'company' : 'companies'}{(() => { const paying = companies.filter((c) => !c.main && c.status === 'active' && c.plan && (!c.billing || ['active', 'past_due'].includes(c.billing.status))); const t = paying.reduce((a, c) => a + monthly(c.plan, c.users, c.founder).price, 0); const trials = companies.filter((c) => c.billing?.status === 'trialing' || (c.trial && !c.trial.over)).length; return (t ? ` · $${t.toLocaleString()}/month paying` : '') + (trials ? ` · ${trials} on free trial` : ''); })()}</span>
        <span className="grow" /><button className="btn primary" id="plat-new" onClick={() => setCreate({})}><Icon name="plus" />New company</button></div>
      <p className="plat-note"><Icon name="lock" size={14} />Each company’s leads, files, email and signings stay inside that company. This page shows account details only.</p>

      <section className="panel">
        <div className="panel-h"><h2>Requests</h2><span className="sub">From the home page</span></div>
        {open.length ? open.map((r) => (
          <div className="plat-req" key={r.id} id={'req-' + r.id}>
            <div className="grow">
              <div className="plat-req-h"><b>{r.name}</b>{r.company ? <span>{r.company}</span> : null}<span className={'pill xs ' + (r.kind === 'signup' ? 'tone-good' : '')}>{r.kind === 'signup' ? 'Wants an account' : 'Wants a demo'}</span>{r.plan && <span className="pill xs">{planById(r.plan)?.name} plan</span>}{r.status === 'contacted' && <span className="pill xs">Contacted</span>}</div>
              <div className="dim plat-meta"><a href={'mailto:' + r.email}>{r.email}</a>{r.phone && <> · <a href={'tel:' + r.phone}>{r.phone}</a></>} · {r.who}{r.size ? `, ${r.size === '1' ? 'just them' : r.size + ' agents'}` : ''} · {ago(r.created)}</div>
              {r.message && <p className="plat-msg">{r.message}</p>}
            </div>
            <div className="plat-acts">
              <button className="btn sm primary" onClick={() => setCreate({ requestId: r.id, name: r.company || '', ownerName: r.name, ownerEmail: r.email, plan: r.plan || '' })}>Create company</button>
              {r.status === 'new' && <button className="btn sm" onClick={() => act('platform/requests/update', { id: r.id, status: 'contacted' }, 'Marked contacted')}>Mark contacted</button>}
              <button className="btn sm ghost" onClick={() => act('platform/requests/update', { id: r.id, status: 'declined' }, 'Request declined')}>Decline</button>
            </div>
          </div>
        )) : <div className="empty">No open requests. New ones from groundhq.app show up here{d.mail ? ' and in your email' : ''}.</div>}
        {done.length > 0 && <div className="plat-done"><button className="btn sm ghost" onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'} {done.length} closed {done.length === 1 ? 'request' : 'requests'}</button>
          {showDone && done.map((r) => <div key={r.id} className="plat-closed"><span>{r.name}{r.company ? ' · ' + r.company : ''}</span><span className="dim">{REQ_STATUS[r.status]} · {when(r.created)}</span>{r.status === 'declined' && <button className="btn sm ghost" onClick={() => act('platform/requests/update', { id: r.id, status: 'new' })}>Reopen</button>}</div>)}</div>}
      </section>

      <section className="panel">
        <div className="panel-h"><h2>Companies</h2></div>
        <table className="grid plat-table">
          <thead><tr><th>Company</th><th>Owner</th><th>Users</th><th>Plan</th><th>Monthly</th><th>Status</th><th>Created</th><th /></tr></thead>
          <tbody>{companies.map((c) => (
            <tr key={c.id} id={'co-' + c.id}>
              <td><b>{c.name}</b>{c.main && <div className="sub-line">Your company</div>}</td>
              <td>{c.owner ? <>{c.owner.name}<div className="sub-line">{c.owner.email}{c.owner.pending ? ' · hasn’t signed in yet' : c.owner.lastLogin ? ' · last in ' + ago(c.owner.lastLogin).toLowerCase() : ''}</div></> : '—'}</td>
              <td className="num">{c.users}</td>
              <td>{c.main ? <span className="dim">—</span> : c.billing ? <>{planById(c.plan)?.name || c.plan}<div className="sub-line">{c.founder ? 'Founding member · billed by card' : 'Billed by card'}</div></> : <select className="input sm plat-plan" aria-label={'Plan for ' + c.name} value={c.plan || ''} onChange={(e) => act('platform/companies/plan', { id: c.id, plan: e.target.value || null }, c.name + ' plan updated')}>
                <option value="">No plan</option>{PLANS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
                {!c.main && <label className="plat-addon"><input type="checkbox" checked={!!c.commercial} onChange={(e) => act('platform/companies/commercial', { id: c.id, on: e.target.checked }, c.name + (e.target.checked ? ': commercial turned on' : ': commercial turned off'))} />Commercial add-on</label>}</td>
              <td className="num">{(() => { const m = !c.main && c.plan && monthly(c.plan, c.users, c.founder); if (!m) return <span className="dim">—</span>; return <>${m.price.toLocaleString()}{m.over > 0 && !m.overLimit && <div className="sub-line">incl. {m.over} extra × ${extraOf(planById(c.plan), c.founder)}</div>}{m.overLimit && <div className="sub-line warn-text">{c.users} users on Solo</div>}</>; })()}</td>
              <td>{c.pausedFor === 'billing' ? <span className="pill xs tone-warn">Paused · unpaid</span> : c.status !== 'active' ? <span className="pill xs tone-warn">Paused</span> : c.trial?.over ? <span className="pill xs tone-warn">Trial ended · no card</span> : c.trial ? <><span className="pill xs">Free trial · no card</span><div className="sub-line">ends {when(c.trial.endsAt)}</div></> : c.billing?.status === 'trialing' ? <><span className="pill xs">Free trial</span><div className="sub-line">ends {when(c.billing.trialEnd)}</div></> : c.billing?.status === 'past_due' ? <span className="pill xs tone-warn">Payment failed</span> : <span className="pill xs tone-good">Active</span>}{c.billing?.cancelAt && <div className="sub-line">cancels {when(c.billing.cancelAt)}</div>}</td>
              <td>{c.main ? '—' : when(c.created)}</td>
              <td className="plat-row-acts">{!c.main && <>
                {c.owner?.pending && <button className="btn sm" onClick={async () => { const r = await act('platform/companies/invite', { id: c.id }); if (r) setMade({ company: c, tempPassword: r.tempPassword, emailed: r.emailed }); }}>Resend invite</button>}
                {c.status === 'active'
                  ? <button className="btn sm" onClick={() => act('platform/companies/status', { id: c.id, status: 'suspended' }, c.name + ' paused')}>Pause</button>
                  : <button className="btn sm" onClick={() => act('platform/companies/status', { id: c.id, status: 'active' }, c.name + ' turned back on')}>Turn on</button>}
                <button className="btn sm ghost danger" onClick={() => setDel(c)}>Delete</button>
              </>}</td>
            </tr>
          ))}</tbody>
        </table>
      </section>

      {create && <CreateCompany init={create} mail={d.mail} onClose={() => setCreate(null)} onMade={(r) => { setCreate(null); setMade(r); load(); }} />}
      {made && <Modal title="Company created" icon="check" onClose={() => setMade(null)} footer={<button className="btn primary" onClick={() => setMade(null)}>Done</button>}>
        <div className="modal-b one">
        <p style={{ margin: 0 }}><b>{made.company.name}</b> is ready. {made.emailed ? <>We emailed {made.company.owner?.name || 'the owner'} a sign-in link and this temporary password.</> : <>Email wasn’t sent — share this temporary password with {made.company.owner?.name || 'the owner'} yourself.</>}</p>
        <div className="temp-pw plat-pw" id="plat-temp"><code>{made.tempPassword}</code><button className="btn sm" onClick={() => { navigator.clipboard?.writeText(made.tempPassword); toast('Copied'); }}>Copy</button></div>
        <p className="dim" style={{ fontSize: 13 }}>They sign in at groundhq.app/login and must pick their own password right away. After that, only they (and anyone they add) can get in. This password won’t be shown again.</p>
        </div>
      </Modal>}
      {del && <DeleteCompany c={del} onClose={() => setDel(null)} onDone={(msg) => { setDel(null); toast(msg); load(); }} />}
    </div>
  );
}

function CreateCompany({ init, mail, onClose, onMade }) {
  const [f, setF] = useState({ name: init.name || '', ownerName: init.ownerName || '', ownerEmail: init.ownerEmail || '', plan: init.plan || '', sendEmail: !!mail });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const go = async () => { setBusy(true); setErr(''); try { onMade(await api('platform/companies', { ...f, requestId: init.requestId })); } catch (e) { setErr(e.message); setBusy(false); } };
  return (
    <Modal title="New company" icon="plus" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" id="co-create" disabled={busy || !f.name.trim() || !f.ownerName.trim() || !f.ownerEmail.trim()} onClick={go}>{busy ? 'Creating…' : 'Create company'}</button></>}>
      <div className="modal-b one">
      <p className="dim" style={{ margin: 0 }}>Makes a separate, empty workspace with its own owner login. You won’t be able to see anything inside it.</p>
      <Field label="Company name" full><input id="co-name" className="input" value={f.name} onChange={set('name')} placeholder="Desert Sky Realty" autoFocus /></Field>
      <Field label="Owner’s name" full><input id="co-owner" className="input" value={f.ownerName} onChange={set('ownerName')} /></Field>
      <Field label="Owner’s email" full><input id="co-email" className="input" type="email" value={f.ownerEmail} onChange={set('ownerEmail')} /></Field>
      <Field label="Plan" full><select id="co-plan" className="input" value={f.plan} onChange={set('plan')}><option value="">Decide later</option>{PLANS.map((p) => <option key={p.id} value={p.id}>{p.name} — ${p.price}/month{p.extra ? `, up to ${p.users} users (+$${p.extra} each after)` : ', 1 user'}</option>)}</select></Field>
      {mail ? <label className="check-line"><input type="checkbox" checked={f.sendEmail} onChange={set('sendEmail')} /> Email the owner their sign-in details</label> : <p className="dim" style={{ fontSize: 13 }}>Email isn’t set up, so you’ll get a temporary password to send yourself.</p>}
      {err && <div className="err-line" role="alert">{err}</div>}
      </div>
    </Modal>
  );
}

function DeleteCompany({ c, onClose, onDone }) {
  const [t, setT] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => { setBusy(true); try { await api('platform/companies/delete', { id: c.id, confirm: t }); onDone(c.name + ' deleted'); } catch (e) { setErr(e.message); setBusy(false); } };
  return (
    <Modal title={'Delete ' + c.name + '?'} icon="trash" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn danger" id="co-delete" disabled={busy || t.trim().toLowerCase() !== c.name.toLowerCase()} onClick={go}>{busy ? 'Deleting…' : 'Delete forever'}</button></>}>
      <div className="modal-b one">
      <p style={{ margin: 0 }}>This permanently removes the company, its {c.users} {c.users === 1 ? 'login' : 'logins'}, and all of its leads, transactions, files, signings and email connections. It can’t be undone.</p>
      <p className="dim">If they only need a break, pause the company instead.</p>
      <Field label={`Type “${c.name}” to confirm`} full><input id="co-confirm" className="input" value={t} onChange={(e) => setT(e.target.value)} /></Field>
      {err && <div className="err-line" role="alert">{err}</div>}
      </div>
    </Modal>
  );
}
