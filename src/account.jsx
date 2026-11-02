import { useApp } from './ctx.js';
import { Icon, Avatar, Modal, Field } from './ui.jsx';

const { useState, useEffect, useRef } = React;

// Asks the server who's signed in. Returns null in the offline preview.
export function useAccount() {
  const [auth, setAuth] = useState({ account: null, checked: false });
  useEffect(() => {
    if (!/^https?:$/.test(location.protocol)) { setAuth({ account: null, checked: true }); return; }
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((a) => setAuth({ account: a && a.email ? a : null, checked: true }))
      .catch(() => setAuth({ account: null, checked: true }));
  }, []);
  return auth;
}

export const api = async (path, body) => {
  const r = await fetch('/api/auth/' + path, body === undefined
    ? { credentials: 'same-origin' }
    : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data;
};

export function AccountMenu({ account }) {
  const { open } = useApp();
  const [show, setShow] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!show) return;
    const f = (e) => { if (ref.current && !ref.current.contains(e.target)) setShow(false); };
    document.addEventListener('mousedown', f);
    return () => document.removeEventListener('mousedown', f);
  }, [show]);
  const [first, ...rest] = (account.name || account.email).split(' ');
  return (
    <span className="menu-wrap" ref={ref}>
      <button className="acct-btn" onClick={() => setShow(!show)} aria-expanded={show} aria-label="Account">
        <Avatar c={{ first, last: rest.join(' ') }} sm />
      </button>
      {show && (
        <div className="menu right">
          <div className="menu-head"><b>{account.name}</b><span>{account.email}</span><span className="pill xs" style={{ alignSelf: 'flex-start' }}>{account.role === 'owner' ? 'Owner' : 'Agent'}</span></div>
          <hr />
          <button onClick={() => { setShow(false); open({ kind: 'password' }); }}>Change password</button>
          {account.role === 'owner' && <button onClick={() => { setShow(false); location.hash = 'admin-logins'; }}>Manage logins</button>}
          <hr />
          <form method="post" action="/api/auth/logout"><button type="submit" className="danger-item">Sign out</button></form>
        </div>
      )}
    </span>
  );
}

export function PasswordModal({ onClose }) {
  const { toast } = useApp();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true); setErr('');
    try { await api('password', f); toast('Password changed'); onClose(); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <Modal title="Change password" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !f.current || f.next.length < 10 || !f.confirm} onClick={save}>Save password</button></>}>
      <form className="modal-b one" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {err && <div className="err-box" role="alert">{err}</div>}
        <Field label="Current password"><input id="pw-current" className="input" type="password" autoComplete="current-password" value={f.current} onChange={set('current')} autoFocus /></Field>
        <Field label="New password (at least 10 characters)"><input id="pw-next" className="input" type="password" autoComplete="new-password" value={f.next} onChange={set('next')} /></Field>
        <Field label="Confirm new password"><input id="pw-confirm" className="input" type="password" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} /></Field>
        <div className="dim" style={{ fontSize: 12.5 }}>Changing your password signs you out on other devices.</div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

// Admin → Logins. Owner creates, resets and removes sign-ins.
export function Logins() {
  const { account, toast } = useApp();
  const [users, setUsers] = useState(null);
  const [err, setErr] = useState('');
  const BLANK = { name: '', email: '', role: 'agent', sides: ['res'] };
  const [f, setF] = useState(BLANK);
  const [issued, setIssued] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const load = () => api('users').then(setUsers).catch((e) => setErr(e.message));
  useEffect(() => { if (account?.role === 'owner') load(); }, [account?.role]);

  if (!account) return <div className="panel empty">Logins are managed on the live site at groundhq.app.</div>;
  if (account.role !== 'owner') return <div className="panel empty">Only the owner can manage logins.</div>;

  const run = async (fn, okMsg) => { setErr(''); try { const r = await fn(); if (r?.tempPassword) setIssued(r); if (okMsg) toast(okMsg); load(); } catch (e) { setErr(e.message); } };
  const copy = (v) => { try { navigator.clipboard.writeText(v).then(() => toast('Copied'), () => {}); } catch (e) {} };
  return (
    <>
      {issued && (
        <div className="panel issued">
          <div className="panel-h"><h2>Temporary password for {issued.user.name}</h2><div className="end"><button className="icon-btn" onClick={() => setIssued(null)} aria-label="Dismiss"><Icon name="x" /></button></div></div>
          <div className="pad col" style={{ gap: 10 }}>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><code className="temp-pw">{issued.tempPassword}</code><button className="btn sm" onClick={() => copy(issued.tempPassword)}><Icon name="copy" size={14} />Copy</button></div>
            <div className="muted">Send this to {issued.user.email} by text or in person. It's shown only once. They'll pick their own password the first time they sign in at groundhq.app.</div>
          </div>
        </div>
      )}
      <div className="panel">
        <div className="panel-h"><h2>Logins</h2><span className="sub">Who can sign in to Groundwork</span></div>
        {err && <div className="pad"><div className="err-box" role="alert">{err}</div></div>}
        {users ? (
          <div className="list">{users.map((u) => (
            <div className="li" key={u.email}>
              <Avatar c={{ first: u.name.split(' ')[0], last: u.name.split(' ')[1] || '' }} sm />
              <div className="grow">
                <div className="row" style={{ gap: 6 }}><span>{u.name}</span><span className="pill xs">{u.role === 'owner' ? 'Owner' : 'Agent'}</span>{u.email === account.email && <span className="pill xs blue">You</span>}{u.mustChange && <span className="pill xs warn">Hasn't set password</span>}</div>
                <div className="sees">
                  <span className="dim">Sees</span>
                  {u.role === 'owner'
                    ? <><span className="side-tag on">Residential</span><span className="side-tag on">Commercial</span><span className="dim">· owners see everything</span></>
                    : <SidePicker value={u.sides} onChange={(sides) => run(() => api('users/update', { email: u.email, sides }), 'Access updated')} />}
                </div>
                <div className="dim" style={{ fontSize: 12.5 }}>{u.email} · {u.lastLogin ? 'last signed in ' + new Date(u.lastLogin).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'never signed in'}</div>
              </div>
              {u.email !== account.email && (confirm === u.email
                ? <span className="row" style={{ gap: 6 }}><button className="btn sm danger" onClick={() => { setConfirm(null); run(() => api('users/remove', { email: u.email }), 'Login removed'); }}>Remove</button><button className="btn sm ghost" onClick={() => setConfirm(null)}>Keep</button></span>
                : <span className="row" style={{ gap: 6 }}><button className="btn sm" onClick={() => run(() => api('users/reset', { email: u.email }))}>Reset password</button><button className="btn sm ghost danger" onClick={() => setConfirm(u.email)}>Remove</button></span>)}
            </div>
          ))}</div>
        ) : <div className="empty">Loading…</div>}
        <form className="pad row add-login" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await api('users', f); setF(BLANK); return r; }, 'Login created'); }}>
          <input id="lg-name" className="input" placeholder="Full name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input id="lg-email" className="input" type="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <select id="lg-role" className="input auto" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="agent">Agent</option><option value="owner">Owner</option></select>
          <div className="sees full-row">
            <span className="muted">Access</span>
            {f.role === 'owner' ? <span className="dim">Owners see residential and commercial.</span> : <SidePicker value={f.sides} onChange={(sides) => setF({ ...f, sides })} />}
            <span className="dim">{f.role === 'owner' ? '' : f.sides.length === 2 ? 'Will see residential and commercial.' : f.sides[0] === 'com' ? 'Will see commercial only.' : 'Will see residential only.'}</span>
          </div>
          <button className="btn primary" type="submit" disabled={!f.name.trim() || !f.email.trim()}><Icon name="plus" />Create login</button>
        </form>
        <div className="pad dim" style={{ fontSize: 12.5, paddingTop: 0 }}>Click Residential or Commercial on a login to turn that side on or off. Changes apply on their next refresh. Removing a login or resetting a password signs that person out right away.</div>
      </div>
    </>
  );
}

// Two toggles; at least one must stay on.
function SidePicker({ value, onChange }) {
  const toggle = (side) => {
    const next = value.includes(side) ? value.filter((x) => x !== side) : [...value, side];
    if (next.length) onChange(['res', 'com'].filter((x) => next.includes(x)));
  };
  return (
    <span className="side-pick" role="group" aria-label="Access">
      {[['res', 'Residential'], ['com', 'Commercial']].map(([k, l]) => (
        <button type="button" key={k} className={'side-tag' + (value.includes(k) ? ' on' : '')} aria-pressed={value.includes(k)} title={value.includes(k) && value.length === 1 ? 'At least one side is required' : ''} onClick={() => toggle(k)}>
          {value.includes(k) && <Icon name="check" size={12} stroke={2.5} />}{l}
        </button>
      ))}
    </span>
  );
}
