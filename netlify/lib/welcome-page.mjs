// /welcome — where Stripe sends people after checkout. Finishes the sign-up in the same
// look as the home page: waits for their company to be ready, then lets them pick a
// password and lands them signed in. The emailed link is the backup.
const LOGO = `<svg width="24" height="24" viewBox="0 0 26 26" aria-hidden="true"><rect x="1" y="3" width="24" height="5" rx="1.5" fill="#0099d7"/><rect x="4" y="10.5" width="18" height="5" rx="1.5" fill="#f4f6f8"/><rect x="7" y="18" width="12" height="5" rx="1.5" fill="#f4f6f8" opacity="0.45"/></svg>`;

export function welcomeFlowPage() {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Welcome · Groundwork</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,700..800&family=Figtree:wght@400;500;600;700&display=swap">
<style>
:root{--paper:#e5e5e5;--card:#fff;--ink:#151a20;--muted:#4e5966;--rule:#d0d4d9;--blue:#0099d7;--blue-ink:#0072a8;--good:#1e7a50}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;background:var(--paper);color:var(--ink);font:16.5px/1.6 'Figtree',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
header{background:#000}
header div{width:min(1180px,100% - 32px);margin:0 auto;height:60px;display:flex;align-items:center}
header a{display:flex;gap:10px;align-items:center;color:#fff;text-decoration:none;font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:18px}
main{width:min(560px,100% - 32px);margin:48px auto 80px}
.track{list-style:none;margin:0 0 22px;padding:0;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;counter-reset:s}
.track li{font-size:13px;font-weight:600;color:var(--muted);counter-increment:s}
.track li::before{content:"";display:block;height:4px;border-radius:4px;background:#c9d0d7;margin-bottom:8px}
.track li.done::before{background:var(--good)}
.track li.on::before{background:var(--blue)}
.track li.on{color:var(--ink)}
.card{background:var(--card);border:1px solid var(--rule);border-radius:18px;padding:32px;box-shadow:0 1px 2px rgba(16,24,40,.05),0 30px 60px -30px rgba(16,24,40,.3)}
h1{font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:clamp(28px,5vw,36px);line-height:1.08;margin:0 0 10px}
p{margin:0 0 14px;color:var(--muted)}
.ok{display:inline-flex;align-items:center;gap:8px;color:var(--good);font-weight:700;font-size:14.5px;margin-bottom:14px}
.ok svg{flex:none}
.spin{width:22px;height:22px;border-radius:50%;border:3px solid #cfe9f6;border-top-color:var(--blue);animation:r 0.9s linear infinite;display:inline-block;vertical-align:middle;margin-right:10px}
@keyframes r{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.spin{animation:none}}
label{display:block;font-size:14px;font-weight:600;margin:16px 0 6px}
input{width:100%;font:inherit;font-size:16px;color:var(--ink);background:#fff;border:1px solid #c3cad2;border-radius:8px;padding:12px}
input:focus{outline:none;border-color:var(--blue);box-shadow:0 0 0 3px rgba(0,153,215,.18)}
input[readonly]{background:#f3f5f7;color:var(--muted)}
.hint{font-size:13px;color:var(--muted);margin-top:6px}
.btn{display:inline-flex;justify-content:center;align-items:center;gap:8px;border:0;border-radius:999px;padding:14px 24px;font:inherit;font-weight:600;cursor:pointer;text-decoration:none;background:var(--blue);color:#fff;width:100%;margin-top:22px}
.btn:hover{background:#0088c7}
.btn[disabled]{opacity:.7;cursor:progress}
.btn.line{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--ink)}
.err{background:#fdecea;color:#a3271f;border-radius:8px;padding:10px 14px;font-weight:500;margin-top:14px}
.next{margin:22px 0 0;padding:16px 18px;background:#f3f5f7;border-radius:12px;font-size:14.5px;color:var(--muted)}
.next b{color:var(--ink)}
:focus-visible{outline:2px solid var(--blue);outline-offset:3px}
</style></head><body>
<header><div><a href="/">${LOGO}Groundwork</a></div></header>
<main>
  <ol class="track" aria-label="Sign-up progress"><li class="done">Plan</li><li class="done">Details</li><li class="done">Payment</li><li class="on" aria-current="step">Password</li></ol>
  <div class="card" id="box" aria-live="polite">
    <div class="ok"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l4 4 10-10"/></svg>Card saved — $0 due today</div>
    <h1>Setting up your company…</h1>
    <p><span class="spin" aria-hidden="true"></span>This usually takes a few seconds.</p>
  </div>
</main>
<script>
(function(){
  var box=document.getElementById('box');
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
  var OK=box.querySelector('.ok').outerHTML;
  var session=new URLSearchParams(location.search).get('session');
  // The session id isn't needed in the address bar after this point.
  try{history.replaceState(null,'','/welcome');}catch(e){}
  function show(html){box.innerHTML=html;var h=box.querySelector('h1');if(h){h.setAttribute('tabindex','-1');h.focus();}}
  function emailOnly(title,msg){show(OK+'<h1>'+title+'</h1><p>'+msg+'</p><a class="btn" href="/login">Go to sign in</a><p class="next">Didn’t get the email? Check spam, or use <a href="/forgot">Forgot password</a> on the sign-in page to get a new link.</p>');}
  function form(d){
    var first=(d.name||'').split(' ')[0];
    show(OK+'<h1>'+(first?'Welcome, '+esc(first)+'.':'Welcome to Groundwork.')+'</h1><p>'+esc(d.company)+' is ready. Pick a password to finish — you’ll go straight in.</p>'+
      '<form method="post" action="/api/auth/setup" id="pw" novalidate><input type="hidden" name="t" value="'+esc(d.token)+'">'+
      '<label for="em">Sign-in email</label><input id="em" name="username" value="'+esc(d.email)+'" autocomplete="username" readonly>'+
      '<label for="next">Password</label><input id="next" name="next" type="password" autocomplete="new-password" minlength="10" required>'+
      '<div class="hint">At least 10 characters. A short phrase works well.</div>'+
      '<label for="confirm">Confirm password</label><input id="confirm" name="confirm" type="password" autocomplete="new-password" minlength="10" required>'+
      '<div class="err" id="pw-err" role="alert" hidden></div><button class="btn" type="submit" id="pw-go">Finish and sign in</button></form>'+
      '<p class="next"><b>Next:</b> import your contacts in Admin → Import / Export, connect your email, and add your agents. We’ve also emailed you these details.</p>');
    var f=document.getElementById('pw'),er=document.getElementById('pw-err');
    f.addEventListener('submit',function(e){
      var a=f.next.value,b=f.confirm.value,m=a.length<10?'Your password needs at least 10 characters.':a!==b?'The two passwords don’t match.':'';
      if(m){e.preventDefault();er.textContent=m;er.hidden=false;(a.length<10?f.next:f.confirm).focus();return;}
      var g=document.getElementById('pw-go');g.disabled=true;g.textContent='Signing you in…';
    });
    document.getElementById('next').focus();
  }
  if(!session){emailOnly('You’re all set.','We’ve emailed you a link to pick your password and sign in.');return;}
  var tries=0;
  (function poll(){
    fetch('/api/billing/welcome?session='+encodeURIComponent(session),{credentials:'same-origin'})
      .then(function(r){return r.json();})
      .then(function(d){
        if(d.state==='ready'&&d.token)return form(d);
        if(d.state==='ready')return emailOnly('Your account is ready.','We’ve emailed '+esc(d.email)+' a link to pick your password. Already picked one? Sign in below.');
        if(d.state==='email-taken')return show('<h1>You already have a login.</h1><p>'+esc(d.email)+' already has a Groundwork login, so we didn’t make a second account. Our team has been told about your payment and will reach out.</p><a class="btn" href="/login">Sign in</a>');
        if(d.state==='unpaid')return show('<h1>Your checkout isn’t finished.</h1><p>No card was saved and nothing was charged. Head back to finish signing up.</p><a class="btn" href="/#start">Back to sign-up</a>');
        if(d.state==='unknown'||d.state==='off')return emailOnly('You’re all set.','If you finished checkout, we’ll email you a link to pick your password within a few minutes.');
        throw 0;
      })
      .catch(function(){
        if(++tries<30)return setTimeout(poll,1500);
        emailOnly('Almost there.','Your payment went through and we’re finishing your setup. We’ll email you a link to pick your password within a few minutes.');
      });
  })();
})();
</script>
</body></html>`;
}
