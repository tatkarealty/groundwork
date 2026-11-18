// Admin → Billing: the owner's plan, trial, what the next bill will be, and a button to
// Stripe's billing page (change card, switch plan, invoices, cancel).
import { useApp } from './ctx.js';
import { Icon } from './ui.jsx';
import { planById, PLANS } from './plans.js';

const { useState, useEffect } = React;
const STATUS = { trial_nocard: ['Free trial — no card yet', 'warn'], trial_ended: ['Trial ended', 'bad'], trialing: ['Free trial', 'ok'], active: ['Active', 'ok'], past_due: ['Payment failed — retrying', 'warn'], unpaid: ['Unpaid — account paused', 'bad'], canceled: ['Cancelled', 'bad'], incomplete: ['Waiting for payment', 'warn'], incomplete_expired: ['Checkout expired', 'bad'], paused: ['Paused', 'bad'] };
const day = (s) => (s ? new Date(s).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '—');
const call = async (path, body) => {
  const r = await fetch('/api/billing/' + path, body === undefined ? { credentials: 'same-origin' } : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again.');
  return j;
};

export function Billing() {
  const { account } = useApp();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { call('status').then(setD).catch((e) => setErr(e.message)); }, []);
  if (!account) return <div className="panel empty">Billing is managed on the live site at groundhq.app.</div>;
  if (err && !d) return <div className="panel empty">{err}</div>;
  if (!d) return <div className="panel empty">Loading billing…</div>;
  if (d.main || !d.billing) return (
    <div className="panel"><div className="panel-h"><h2>Billing</h2></div>
      <div className="pad muted">{d.main ? 'Tatka Realty runs Groundwork, so there’s nothing to bill here.' : `Your plan${d.plan ? ` (${planById(d.plan)?.name})` : ''} is billed directly by Groundwork, not by card here. Reply to any Groundwork email to change it.`}</div></div>);

  const b = d.billing, p = planById(b.plan);
  const [label, tone] = STATUS[b.status] || [b.status, 'warn'];
  const addCard = async () => { setBusy(true); setErr(''); try { const r = await call('add-card', {}); location.href = r.url; } catch (e) { setErr(e.message); setBusy(false); } };
  const portal = async () => { setBusy(true); setErr(''); try { const r = await call('portal', {}); location.href = r.url; } catch (e) { setErr(e.message); setBusy(false); } };
  const over = Math.max(0, b.users - (b.included || 0));
  return (
    <div className="panel billing">
      <div className="panel-h"><h2>Billing</h2><span className={'pill bill-' + tone}>{label}</span></div>
      <div className="pad">
        {b.founder && <div className="bill-banner founder"><b>Founding member pricing.</b> Your price is locked in for as long as your subscription stays active. If you cancel, it can’t be restored.</div>}
        {b.status === 'trial_nocard' && <div className="bill-banner warn">Your free trial runs until <b>{day(b.trialEnd)}</b>. Add a card before then to keep Groundwork running. You won’t be charged until the trial ends.</div>}
        {b.status === 'trialing' && <div className="bill-banner">Your free trial runs until <b>{day(b.trialEnd)}</b>. Your card won’t be charged before then.</div>}
        {b.status === 'past_due' && <div className="bill-banner warn">We couldn’t charge your card. Stripe will try again over the next few days. Update your card to keep your account on.</div>}
        {b.cancelAt && <div className="bill-banner warn">Your plan is set to end on <b>{day(b.cancelAt)}</b>. Turn it back on in Manage billing if you change your mind.</div>}
        <div className="bill-grid">
          <div><span className="dim">Plan</span><b>{p?.name || b.plan}</b><span className="muted">${b.base ?? p?.price}/month{p?.extra ? `, includes ${p.users} users` : ' · 1 user'}{b.founder && <> · <s>${p?.price}</s></>}</span></div>
          <div><span className="dim">Users</span><b>{b.users}{b.included ? ` of ${b.included} included` : ''}</b><span className="muted">{over && b.extra ? `${over} additional × $${b.extra}/month` : b.extra ? 'Each user past that is $' + b.extra + '/month' : 'Switch to Team to add people'}</span></div>
          <div><span className="dim">{b.status === 'trialing' || b.needsCard ? 'First bill' : 'Next bill'}</span><b>${b.monthly ?? '—'}/month</b><span className="muted">{b.status === 'trialing' || b.needsCard ? 'after ' + day(b.trialEnd) : b.periodEnd ? 'on ' + day(b.periodEnd) : ''}</span></div>
        </div>
        {err && <div className="err-line" role="alert" style={{ marginTop: 12 }}>{err}</div>}
        <div className="row" style={{ gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
          {b.needsCard
            ? <><button className="btn primary" onClick={addCard} disabled={busy || !d.enabled}><Icon name="plus" size={15} />{busy ? 'Opening…' : 'Add a card'}</button>
              <span className="muted" style={{ fontSize: 13.5 }}>{d.enabled ? 'Opens Stripe’s secure card page. You keep the rest of your free trial.' : 'Card payments are being set up. We’ll email you when you can add one.'}</span></>
            : <><button className="btn primary" onClick={portal} disabled={busy || !d.enabled}><Icon name="ext" size={15} />{busy ? 'Opening…' : 'Manage billing'}</button>
              <span className="muted" style={{ fontSize: 13.5 }}>Change your card or plan, download invoices, or cancel. Opens Stripe’s secure billing page.</span></>}
        </div>
        <details className="bill-plans"><summary>Compare plans</summary>
          <ul>{PLANS.map((x) => <li key={x.id}><b>{x.name}</b> — ${x.price}/month, {x.users === 1 ? '1 user' : `up to ${x.users} users, then $${x.extra}/month each`}</li>)}</ul>
        </details>
      </div>
    </div>
  );
}
