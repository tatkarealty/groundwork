// Sign-in and set-password pages, served by the edge gate before the app loads.

import ICONS from './icons.gen.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const LOGO = `<svg width="30" height="30" viewBox="0 0 26 26" aria-hidden="true"><rect x="1" y="3" width="24" height="5" rx="1.5" fill="#0099d7"/><rect x="4" y="10.5" width="18" height="5" rx="1.5" fill="#f4f6f8"/><rect x="7" y="18" width="12" height="5" rx="1.5" fill="#f4f6f8" opacity="0.45"/></svg>`;

const shell = (title, body) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)} · Groundwork</title>
${ICONS}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,600..800&family=IBM+Plex+Sans:wght@400;500;600&display=swap">
<style>
:root{color-scheme:dark;--bg:#08090a;--panel:#0f1113;--line:#22262a;--line2:#2e3338;--fg:#f4f6f8;--muted:#9aa3ac;--dim:#69727b;--blue:#0099d7;--blue-hi:#29b3ec;--bad:#ec5f56}
*{box-sizing:border-box}html,body{height:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased;display:grid;place-items:center;padding:24px max(16px,env(safe-area-inset-right)) 24px max(16px,env(safe-area-inset-left))}
body::before{content:'';position:fixed;inset:0;pointer-events:none;background:radial-gradient(700px 360px at 50% -10%,rgba(0,153,215,.16),transparent 70%)}
main{width:min(400px,100%);position:relative}
.brand{display:flex;align-items:center;gap:10px;margin-bottom:28px}
.brand b{font-family:'Archivo','Arial Narrow',system-ui,sans-serif;font-weight:800;font-stretch:118%;font-size:20px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:26px 24px}
h1{font-family:'Archivo','Arial Narrow',system-ui,sans-serif;font-stretch:110%;font-weight:700;font-size:22px;margin:0 0 4px;text-wrap:balance}
p.sub{color:var(--muted);margin:0 0 20px;font-size:14px}
label{display:block;font-size:13px;color:var(--muted);margin:14px 0 6px}
input{width:100%;background:var(--bg);color:var(--fg);border:1px solid var(--line2);border-radius:7px;padding:10px 12px;font:inherit;outline:none}
input:focus{border-color:var(--blue);box-shadow:0 0 0 3px rgba(0,153,215,.18)}
button{width:100%;margin-top:20px;background:var(--blue);color:#fff;border:0;border-radius:7px;padding:11px 14px;font:inherit;font-weight:600;cursor:pointer}
button:hover{background:var(--blue-hi)}
button:focus-visible,input:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.err{background:rgba(236,95,86,.12);color:var(--bad);border-radius:7px;padding:9px 12px;font-size:14px;margin-bottom:6px}
.foot{color:var(--dim);font-size:12.5px;margin-top:18px;text-align:center}
.link{background:none;color:var(--muted);width:auto;margin:14px auto 0;display:block;padding:4px 8px;font-weight:500}
.link:hover{background:none;color:var(--fg)}
.hint{color:var(--dim);font-size:12.5px;margin-top:6px}
</style></head><body><main>
<div class="brand">${LOGO}<b>Groundwork</b></div>
${body}
<div class="foot"><a href="/" style="color:inherit">Groundwork</a> · Authorized users only</div>
</main></body></html>`;

const LOGIN_ERRORS = {
  invalid: 'That email and password don’t match. Try again.',
  locked: 'Too many failed attempts. Wait 15 minutes, then try again.',
  missing: 'Enter your email and password.',
  expired: 'Your session ended. Sign in again.',
  paused: 'Your company’s Groundwork account is paused. Contact your broker or Groundwork support.',
  closed: 'That company’s Groundwork account has been closed.',
};

export function loginPage(error) {
  const msg = LOGIN_ERRORS[error];
  return shell('Sign in', `
<div class="card">
  <h1>Sign in</h1>
  <p class="sub">Use the email and password your broker gave you.</p>
  ${msg ? `<div class="err" role="alert">${esc(msg)}</div>` : ''}
  <form method="post" action="/api/auth/login">
    <label for="email">Email</label>
    <input id="email" name="email" type="email" autocomplete="username" required autofocus>
    <label for="password">Password</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required>
    <button type="submit">Sign in</button>
  </form>
</div>
<div class="foot" style="margin-top:14px">Forgot your password? Ask your broker to reset it.</div>`);
}

const PW_ERRORS = {
  current: 'Your current password is wrong.',
  short: 'The new password needs at least 10 characters.',
  match: 'The new passwords don’t match.',
  same: 'Pick a password different from the temporary one.',
};

export function setPasswordPage(user, error) {
  const msg = PW_ERRORS[error];
  return shell('Set your password', `
<div class="card">
  <h1>Set your password</h1>
  <p class="sub">Welcome, ${esc(user.name || user.email)}. Replace your temporary password before you continue.</p>
  ${msg ? `<div class="err" role="alert">${esc(msg)}</div>` : ''}
  <form method="post" action="/api/auth/password">
    <label for="current">Temporary password</label>
    <input id="current" name="current" type="password" autocomplete="current-password" required autofocus>
    <label for="next">New password</label>
    <input id="next" name="next" type="password" autocomplete="new-password" minlength="10" required>
    <div class="hint">At least 10 characters. A short phrase works well.</div>
    <label for="confirm">Confirm new password</label>
    <input id="confirm" name="confirm" type="password" autocomplete="new-password" minlength="10" required>
    <input type="hidden" name="username" value="${esc(user.email)}" autocomplete="username">
    <button type="submit">Save and continue</button>
  </form>
  <form method="post" action="/api/auth/logout"><button class="link" type="submit">Sign out</button></form>
</div>`);
}

export function blockedPage(user, why) {
  return shell('Account paused', `<div class="card"><h1>${why === 'suspended' ? 'This account is paused' : 'This account is closed'}</h1><p class="sub">${why === 'suspended' ? 'Your company’s Groundwork account is paused right now. Your data is safe — contact your broker or Groundwork support to turn it back on.' : 'This company’s Groundwork account no longer exists.'}</p>
  <form method="post" action="/api/auth/logout"><button type="submit">Sign out</button></form></div>`);
}

export function unavailablePage() {
  return shell('Unavailable', `<div class="card"><h1>Sign-in isn’t set up yet</h1><p class="sub">The site owner needs to finish configuring logins.</p></div>`);
}
