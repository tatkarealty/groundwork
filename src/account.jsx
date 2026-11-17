import { useApp } from './ctx.js';
import { Icon, Avatar, Modal, Field } from './ui.jsx';
import { uid } from './lib.js';

const { useState, useEffect, useRef } = React;

// Light is the default; dark is kept as an option. The choice lives in this browser only.
export function toggleTheme() {
  const dark = document.documentElement.dataset.theme !== 'dark';
  if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
  try { localStorage.setItem('gw:theme', dark ? 'dark' : 'light'); } catch {}
  window.dispatchEvent(new Event('gw-theme'));
}

// Sun/moon button in the top bar: one click flips light and dark.
export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  useEffect(() => { const f = () => setDark(document.documentElement.dataset.theme === 'dark'); window.addEventListener('gw-theme', f); return () => window.removeEventListener('gw-theme', f); }, []);
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <button className="icon-btn theme-toggle" id="theme-toggle" onClick={toggleTheme} title={label} aria-label={label}>
      {dark
        ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
        : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>}
    </button>
  );
}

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
          <div className="menu-head"><b>{account.name}</b><span>{account.email}</span>{account.company && <span>{account.company.name}</span>}<span className="pill xs" style={{ alignSelf: 'flex-start' }}>{{ owner: 'Owner', lead: 'Team lead' }[account.role] || 'Agent'}</span></div>
          <hr />
          <button onClick={() => { setShow(false); location.hash = 'email'; }} id="menu-email">Email settings</button>
          {account.platform && <button id="menu-platform" onClick={() => { setShow(false); location.hash = 'platform'; }}>Platform</button>}
          <button id="menu-theme" onClick={() => { setShow(false); toggleTheme(); }}>{document.documentElement.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
          <button onClick={() => { setShow(false); open({ kind: 'password' }); }}>Change password</button>
          {(account.role === 'owner' || account.role === 'lead') && <button onClick={() => { setShow(false); location.hash = 'admin-logins'; }}>{account.role === 'lead' ? 'My team' : 'Users & teams'}</button>}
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

// Admin → Users & teams. The owner manages everyone and every team; a team lead
// adds, resets and removes the agents on their own team.
export const ROLE_LABEL = { owner: 'Broker / Owner', lead: 'Team lead', agent: 'Agent' };
export function Logins() {
  const { s, account, toast, dispatch } = useApp();
  const isOwner = account?.role === 'owner', isLead = account?.role === 'lead';
  const [users, setUsers] = useState(null);
  const [teams, setTeams] = useState([]);
  const [err, setErr] = useState('');
  const mySides = account?.sides || ['res', 'com'];
  const BLANK = { name: '', email: '', role: 'agent', team: isLead ? account.team : '', sides: [mySides[0] || 'res'] };
  const [f, setF] = useState(BLANK);
  const [issued, setIssued] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [newTeam, setNewTeam] = useState({ name: '', external: false });
  const load = () => Promise.all([api('users'), fetch('/api/auth/teams', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : [])).catch(() => [])]).then(([u, t]) => { setUsers(u); setTeams(Array.isArray(t) ? t : []); }).catch((e) => setErr(e.message));
  useEffect(() => { if (isOwner || isLead) load(); }, [account?.role]);

  if (!account) return <div className="panel empty">Logins are managed on the live site at groundhq.app.</div>;
  if (!isOwner && !isLead) return <div className="panel empty">Only the owner or a team lead can manage logins.</div>;

  // Keep the people you can assign leads to in step with the logins.
  const ensureCrmUser = (u) => {
    const ex = s.users.find((x) => (x.email || '').toLowerCase() === u.email.toLowerCase());
    const data = { name: u.name, email: u.email, role: ROLE_LABEL[u.role], team: u.team || null };
    if (!ex) dispatch({ type: 'user/add', user: { id: uid('u'), ...data } });
    else if (ex.team !== data.team || ex.role !== data.role) dispatch({ type: 'user/update', id: ex.id, patch: data });
  };
  const run = async (fn, okMsg) => { setErr(''); try { const r = await fn(); if (r?.tempPassword) setIssued(r); if (r?.user) ensureCrmUser(r.user); if (okMsg) toast(okMsg); load(); return r; } catch (e) { setErr(e.message); } };
  const tApi = (path, body) => fetch('/api/auth/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Something went wrong.'); return d; });
  const copy = (v) => { try { navigator.clipboard.writeText(v).then(() => toast('Copied'), () => {}); } catch (e) {} };
  const teamName = (id) => teams.find((t) => t.id === id)?.name;
  const myTeam = teams.find((t) => t.id === account.team);
  const groups = isOwner
    ? [...teams.map((t) => ({ key: t.id, title: t.name, team: t, list: (users || []).filter((u) => u.team === t.id) })), { key: 'none', title: 'Brokerage (no team)', list: (users || []).filter((u) => !u.team || !teams.some((t) => t.id === u.team)) }].filter((g) => g.list.length || g.team)
    : [{ key: account.team, title: myTeam?.name || 'My team', team: myTeam, list: users || [] }];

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
      {err && <div className="err-box" role="alert" style={{ marginBottom: 12 }}>{err}</div>}

      {isOwner && (
        <div className="panel">
          <div className="panel-h"><h2>Teams</h2><span className="sub">Team leads add and remove the agents on their team, see their team's people, and review their team's documents</span></div>
          {teams.length ? <div className="list">{teams.map((t) => (
            <div className="li" key={t.id} id={'team-' + t.id}>
              <span className="team-ic"><Icon name="people" size={15} /></span>
              <div className="grow">
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><b>{t.name}</b>{t.external && <span className="pill xs warn">Outside brokerage</span>}</div>
                <div className="dim" style={{ fontSize: 12.5 }}>{t.members} {t.members === 1 ? 'person' : 'people'}{t.leads.length ? ' · led by ' + t.leads.join(', ') : ' · no team lead yet'}</div>
              </div>
              <label className="row dim" style={{ gap: 6, fontSize: 13 }} title="Outside-brokerage teams review their own transaction documents; they don't show up in your review queue."><input type="checkbox" checked={!!t.external} onChange={(e) => run(() => tApi('teams/update', { id: t.id, external: e.target.checked }), e.target.checked ? 'Marked as an outside brokerage' : 'Marked as part of your brokerage')} />Outside brokerage</label>
              {!t.members && <button className="btn sm ghost danger" onClick={() => run(() => tApi('teams/remove', { id: t.id }), 'Team removed')}>Remove</button>}
            </div>
          ))}</div> : <div className="empty">No teams yet. Everyone works directly under you until you add one.</div>}
          <form className="pad row" style={{ gap: 8, flexWrap: 'wrap', borderTop: '1px solid var(--line)' }} onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await tApi('teams', newTeam); setNewTeam({ name: '', external: false }); return r; }, 'Team created'); }}>
            <input id="team-name" className="input" style={{ maxWidth: 260 }} placeholder="Team name, e.g. Ortiz Group" value={newTeam.name} onChange={(e) => setNewTeam({ ...newTeam, name: e.target.value })} />
            <label className="row dim" style={{ gap: 6, fontSize: 13 }}><input type="checkbox" checked={newTeam.external} onChange={(e) => setNewTeam({ ...newTeam, external: e.target.checked })} />Outside brokerage (reviews its own documents)</label>
            <button className="btn" type="submit" disabled={!newTeam.name.trim()}><Icon name="plus" />Add team</button>
          </form>
        </div>
      )}

      <div className="panel">
        <div className="panel-h"><h2>{isOwner ? 'Logins' : 'My team' + (myTeam ? ' · ' + myTeam.name : '')}</h2><span className="sub">{isOwner ? 'Who can sign in to Groundwork' : 'Add, reset and remove the agents on your team'}</span></div>
        {users ? groups.map((g) => (
          <div key={g.key} className="login-group">
            {isOwner && <div className="group-h">{g.title}{g.team?.external && <span className="pill xs warn">Outside brokerage</span>}</div>}
            {g.list.length ? <div className="list">{g.list.map((u) => {
              const editable = u.email !== account.email && (isOwner || u.role === 'agent');
              return (
                <div className="li" key={u.email}>
                  <Avatar c={{ first: u.name.split(' ')[0], last: u.name.split(' ')[1] || '' }} sm />
                  <div className="grow">
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><span>{u.name}</span>
                      {isOwner && u.email !== account.email
                        ? <select className="input sm auto" aria-label={'Role for ' + u.name} value={u.role} onChange={(e) => run(() => api('users/update', { email: u.email, role: e.target.value, ...(e.target.value === 'lead' && !u.team && teams[0] ? { team: teams[0].id } : {}) }), 'Role updated')}><option value="agent">Agent</option><option value="lead" disabled={!teams.length}>Team lead</option><option value="owner">Owner</option></select>
                        : <span className="pill xs">{ROLE_LABEL[u.role] || u.role}</span>}
                      {isOwner && u.email !== account.email && u.role !== 'owner' && <select className="input sm auto" aria-label={'Team for ' + u.name} value={u.team || ''} onChange={(e) => run(() => api('users/update', { email: u.email, team: e.target.value || null }), 'Team updated')}>{u.role !== 'lead' && <option value="">No team</option>}{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
                      {u.email === account.email && <span className="pill xs blue">You</span>}{u.mustChange && <span className="pill xs warn">Hasn't set password</span>}
                    </div>
                    <div className="sees">
                      <span className="dim">Sees</span>
                      {u.role === 'owner'
                        ? <><span className="side-tag on">Residential</span><span className="side-tag on">Commercial</span><span className="dim">· owners see everything</span></>
                        : editable ? <SidePicker value={u.sides} allowed={isOwner ? null : mySides} onChange={(sides) => run(() => api('users/update', { email: u.email, sides }), 'Access updated')} />
                        : <>{u.sides.map((x) => <span key={x} className="side-tag on">{x === 'res' ? 'Residential' : 'Commercial'}</span>)}</>}
                      {u.role !== 'owner' && <span className="dim">· {u.role === 'lead' ? 'their whole team’s people' : 'only their own people'}</span>}
                    </div>
                    <div className="dim" style={{ fontSize: 12.5 }}>{u.email} · {u.lastLogin ? 'last signed in ' + new Date(u.lastLogin).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'never signed in'}</div>
                  </div>
                  {editable && (confirm === u.email
                    ? <span className="row" style={{ gap: 6 }}><button className="btn sm danger" onClick={() => { setConfirm(null); run(() => api('users/remove', { email: u.email }), 'Login removed'); }}>Remove</button><button className="btn sm ghost" onClick={() => setConfirm(null)}>Keep</button></span>
                    : <span className="row" style={{ gap: 6 }}><button className="btn sm" onClick={() => run(() => api('users/reset', { email: u.email }))}>Reset password</button><button className="btn sm ghost danger" onClick={() => setConfirm(u.email)}>Remove</button></span>)}
                </div>
              );
            })}</div> : <div className="empty" style={{ padding: '10px 18px' }}>No one on this team yet.</div>}
          </div>
        )) : <div className="empty">Loading…</div>}
        <form className="pad row add-login" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await api('users', f); setF(BLANK); return r; }, 'Login created'); }}>
          <input id="lg-name" className="input" placeholder="Full name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input id="lg-email" className="input" type="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          {isOwner && <select id="lg-role" className="input auto" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value, team: e.target.value === 'lead' && !f.team ? teams[0]?.id || '' : f.team })}><option value="agent">Agent</option><option value="lead" disabled={!teams.length}>Team lead</option><option value="owner">Owner</option></select>}
          {isOwner && f.role !== 'owner' && <select id="lg-team" className="input auto" value={f.team} onChange={(e) => setF({ ...f, team: e.target.value })}>{f.role !== 'lead' && <option value="">No team</option>}{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
          <div className="sees full-row">
            <span className="muted">Access</span>
            {f.role === 'owner' ? <span className="dim">Owners see residential and commercial.</span> : <SidePicker value={f.sides} allowed={isOwner ? null : mySides} onChange={(sides) => setF({ ...f, sides })} />}
            <span className="dim">{f.role === 'owner' ? '' : (f.sides.length === 2 ? 'Residential and commercial' : f.sides[0] === 'com' ? 'Commercial only' : 'Residential only') + (f.role === 'lead' ? ', for everyone on ' + (teamName(f.team) || 'their team') : ', their own people') + '.'}</span>
          </div>
          <button className="btn primary" type="submit" disabled={!f.name.trim() || !f.email.trim()}><Icon name="plus" />{isLead ? 'Add agent' : 'Create login'}</button>
        </form>
        <div className="pad dim" style={{ fontSize: 12.5, paddingTop: 0 }}>{isOwner ? 'Agents see only their own people; team leads see everyone on their team; you see everything. Removing a login or resetting a password signs that person out right away.' : 'Agents you add join your team and see only their own people. You can give them the sides you have access to.'}</div>
      </div>
    </>
  );
}

function SidePicker({ value, onChange, allowed }) {
  const toggle = (side) => {
    if (allowed && !allowed.includes(side)) return;
    const next = value.includes(side) ? value.filter((x) => x !== side) : [...value, side];
    if (next.length) onChange(['res', 'com'].filter((x) => next.includes(x)));
  };
  return (
    <span className="side-pick" role="group" aria-label="Access">
      {[['res', 'Residential'], ['com', 'Commercial']].filter(([k]) => !allowed || allowed.includes(k)).map(([k, l]) => (
        <button type="button" key={k} className={'side-tag' + (value.includes(k) ? ' on' : '')} aria-pressed={value.includes(k)} title={value.includes(k) && value.length === 1 ? 'At least one side is required' : ''} onClick={() => toggle(k)}>
          {value.includes(k) && <Icon name="check" size={12} stroke={2.5} />}{l}
        </button>
      ))}
    </span>
  );
}
