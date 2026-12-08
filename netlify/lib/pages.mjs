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
:root{color-scheme:light;--bg:#e5e5e5;--panel:#fff;--line:#d0d4d9;--line2:#c3cad2;--fg:#151a20;--muted:#4e5966;--dim:#6b7580;--blue:#0099d7;--blue-hi:#0088c7;--blue-ink:#0072a8;--bad:#a3271f}
*{box-sizing:border-box}html,body{min-height:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:15.5px/1.55 'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased}
.top{background:#0b0d10;height:58px;display:flex;align-items:center;padding:0 max(20px,env(safe-area-inset-left))}
.top a{display:flex;align-items:center;gap:10px;color:#fff;text-decoration:none}
.top b{font-family:'Archivo','Arial Narrow',system-ui,sans-serif;font-weight:800;font-stretch:118%;font-size:19px}
main{width:min(420px,100% - 32px);margin:56px auto 48px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:28px 26px;box-shadow:0 1px 2px rgba(16,24,40,.05),0 24px 48px -28px rgba(16,24,40,.28)}
h1{font-family:'Archivo','Arial Narrow',system-ui,sans-serif;font-stretch:110%;font-weight:800;font-size:24px;margin:0 0 6px;text-wrap:balance}
p.sub{color:var(--muted);margin:0 0 20px;font-size:14.5px}
label{display:block;font-size:13.5px;font-weight:600;color:var(--fg);margin:16px 0 6px}
input{width:100%;background:#fff;color:var(--fg);border:1px solid var(--line2);border-radius:8px;padding:11px 12px;font:inherit;font-size:16px;outline:none}
input:focus{border-color:var(--blue);box-shadow:0 0 0 3px rgba(0,153,215,.18)}
button{width:100%;margin-top:22px;background:var(--blue);color:#fff;border:0;border-radius:8px;padding:12px 14px;font:inherit;font-weight:600;cursor:pointer}
button:hover{background:var(--blue-hi)}
button:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
a{color:var(--blue-ink)}
.err{background:#fdecea;color:var(--bad);border-radius:8px;padding:10px 12px;font-size:14px;margin-bottom:6px}
.foot{color:var(--dim);font-size:12.5px;margin-top:18px;text-align:center}
.foot a{color:inherit}
.link{background:none;color:var(--muted);width:auto;margin:14px auto 0;display:block;padding:4px 8px;font-weight:500}
.link:hover{background:none;color:var(--fg)}
.hint{color:var(--dim);font-size:12.5px;margin-top:6px}
</style></head><body>
<header class="top"><a href="/">${LOGO}<b>Groundwork</b></a></header>
<main>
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
  <p class="sub">Use your Groundwork email and password.</p>
  ${msg ? `<div class="err" role="alert">${esc(msg)}</div>` : ''}
  <form method="post" action="/api/auth/login">
    <label for="email">Email</label>
    <input id="email" name="email" type="email" autocomplete="username" required autofocus>
    <label for="password">Password</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required>
    <button type="submit">Sign in</button>
  </form>
</div>
<div class="foot" style="margin-top:14px"><a href="/forgot" style="color:inherit">Forgot your password?</a></div>`);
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

export function blockedPage(user, why, { billing = false } = {}) {
  // Paused because a payment failed: the owner can fix the card right here.
  if (why === 'suspended' && billing) {
    const owner = user.role === 'owner';
    return shell('Account paused', `<div class="card"><h1>Your account is paused for billing</h1><p class="sub">${owner ? 'We couldn’t collect your Groundwork payment, so your account is paused. Your data is safe. Update your card and it turns back on within a minute.' : 'Your company’s Groundwork payment didn’t go through, so the account is paused. Your data is safe. Ask your company’s owner to update the card.'}</p>
  ${owner ? `<div class="err" id="bill-err" role="alert" hidden></div><button type="button" id="bill">Update payment</button>
  <script>document.getElementById('bill').onclick=function(){var b=this,e=document.getElementById('bill-err');b.disabled=true;b.textContent='Opening…';fetch('/api/billing/portal',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(function(r){return r.json()}).then(function(j){if(j.url)location.href=j.url;else throw new Error(j.error||'Try again.')}).catch(function(x){e.textContent=x.message;e.hidden=false;b.disabled=false;b.textContent='Update payment'})}</script>` : ''}
  <form method="post" action="/api/auth/logout"><button class="link" type="submit">Sign out</button></form></div>`);
  }
  return shell('Account paused', `<div class="card"><h1>${why === 'suspended' ? 'This account is paused' : 'This account is closed'}</h1><p class="sub">${why === 'suspended' ? 'Your company’s Groundwork account is paused right now. Your data is safe — contact your broker or Groundwork support to turn it back on.' : 'This company’s Groundwork account no longer exists.'}</p>
  <form method="post" action="/api/auth/logout"><button type="submit">Sign out</button></form></div>`);
}

// A no-card free trial has run out. The owner can add a card right here; data is untouched.
// inApp: the iPhone app, where Apple doesn't allow an outside payment screen, so the card is added on the web.
export function trialEndedPage(user, org, cardsOn, inApp = false) {
  const owner = user.role === 'owner';
  if (inApp && owner && cardsOn) cardsOn = false;
  const body = inApp && owner ? 'Sign in to groundhq.app in a web browser to add a card. Your leads, files and settings are saved exactly as you left them.'
    : !owner ? 'Your company’s free trial has ended. Ask your company’s owner to add a card, and everything picks up right where you left off.'
    : cardsOn ? 'Add a card to keep going. Your leads, files and settings are saved exactly as you left them.'
    : 'Reply to your welcome email and we’ll get you set up to keep going. Your leads, files and settings are saved exactly as you left them.';
  return shell('Trial ended', `<div class="card"><h1>Your free trial has ended</h1><p class="sub">${esc(body)}</p>
  ${owner && cardsOn ? `<div class="err" id="card-err" role="alert" hidden></div><button type="button" id="card">Add a card</button>
  <script>document.getElementById('card').onclick=function(){var b=this,e=document.getElementById('card-err');b.disabled=true;b.textContent='Opening…';fetch('/api/billing/add-card',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(function(r){return r.json()}).then(function(j){if(j.url)location.href=j.url;else throw new Error(j.error||'Try again.')}).catch(function(x){e.textContent=x.message;e.hidden=false;b.disabled=false;b.textContent='Add a card'})}</script>` : ''}
  <form method="post" action="/api/auth/logout"><button class="link" type="submit">Sign out</button></form></div>`);
}

const SETUP_ERRORS = { short: 'Your password needs at least 10 characters.', match: 'The two passwords don’t match.', expired: 'That link has expired or was already used. Ask for a new one below.' };

// Pick a password from a one-time emailed link (welcome or reset).
export function setupPage(token, error, valid) {
  const msg = SETUP_ERRORS[error];
  if (!valid) return shell('Link expired', `<div class="card"><h1>This link has expired</h1><p class="sub">Password links work once and expire. Enter your email and we’ll send a fresh one.</p>
  <form method="post" action="/api/auth/forgot"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" required autofocus><button type="submit">Send a new link</button></form></div>`);
  return shell('Pick a password', `<div class="card"><h1>Pick a password</h1><p class="sub">Signing in as ${esc(valid.email)}.</p>
  ${msg ? `<div class="err" role="alert">${esc(msg)}</div>` : ''}
  <form method="post" action="/api/auth/setup">
    <input type="hidden" name="t" value="${esc(token)}">
    <input type="hidden" name="username" value="${esc(valid.email)}" autocomplete="username">
    <label for="next">New password</label>
    <input id="next" name="next" type="password" autocomplete="new-password" minlength="10" required autofocus>
    <div class="hint">At least 10 characters. A short phrase works well.</div>
    <label for="confirm">Confirm password</label>
    <input id="confirm" name="confirm" type="password" autocomplete="new-password" minlength="10" required>
    <button type="submit">Save and sign in</button>
  </form></div>`);
}

export function forgotPage(sent) {
  if (sent) return shell('Check your email', `<div class="card"><h1>Check your email</h1><p class="sub">If that email has a Groundwork login, we’ve sent a link to pick a new password. It works once and expires in 1 hour.</p><a href="/login">Back to sign in</a></div>`);
  return shell('Forgot password', `<div class="card"><h1>Forgot your password?</h1><p class="sub">Enter your sign-in email and we’ll send you a link to pick a new one.</p>
  <form method="post" action="/api/auth/forgot"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" required autofocus><button type="submit">Send link</button></form>
  <a class="link" href="/login" style="text-align:center;text-decoration:none">Back to sign in</a></div>`);
}

// Where Stripe sends people after checkout. The company is created by Stripe's webhook a few seconds later.
export function welcomePage() {
  return shell('You’re in', `<div class="card"><h1>You’re all set</h1><p class="sub">Thanks for starting your Groundwork trial. We’re setting up your company now and emailing you a link to pick your password. It usually arrives within a minute.</p>
  <p class="sub" style="margin-bottom:0">Don’t see it? Check spam, or <a href="/forgot">send the link again</a>.</p></div>`);
}

export function unavailablePage() {
  return shell('Unavailable', `<div class="card"><h1>Sign-in isn’t set up yet</h1><p class="sub">The site owner needs to finish configuring logins.</p></div>`);
}
