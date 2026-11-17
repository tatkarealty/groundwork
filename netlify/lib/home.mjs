// The public home page at groundhq.app for signed-out visitors: what Groundwork is, and
// a form to request a demo or an account. Requests land on the Platform page.
import ICONS from './icons.gen.mjs';
import { PLANS } from '../../src/plans.js';

const MARKS = { solo: 48, team: 72, brokerage: 96 };
const SIZE = { solo: '1', team: '6-20', brokerage: '21-50' };
const planCol = (p) => `<div class="plan" id="plan-${p.id}">
    <span class="mark" style="width:${MARKS[p.id]}px;background:${p.id === 'team' ? 'var(--blue)' : p.id === 'brokerage' ? 'var(--ink)' : '#8a939c'}"></span>
    <h3>${p.name}</h3>
    <p class="price"><b class="disp">$${p.price}</b><span>/month</span></p>
    <p class="seats">${p.users === 1 ? '1 user' : `Up to ${p.users} users`}${p.extra ? `, then $${p.extra}/month per additional user` : ''}</p>
    <p class="blurb">${p.blurb}</p>
    <a class="btn ${p.id === 'team' ? 'blue' : 'line'}" href="#request" data-kind="signup" data-plan="${p.id}" data-size="${SIZE[p.id]}">Get started</a>
  </div>`;

const LOGO = (s = 28) => `<svg width="${s}" height="${s}" viewBox="0 0 26 26" aria-hidden="true"><rect x="1" y="3" width="24" height="5" rx="1.5" fill="#0099d7"/><rect x="4" y="10.5" width="18" height="5" rx="1.5" fill="#f4f6f8"/><rect x="7" y="18" width="12" height="5" rx="1.5" fill="#f4f6f8" opacity="0.45"/></svg>`;

export function homePage() {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Groundwork — CRM, transactions and e-signing for real estate</title>
<meta name="description" content="Groundwork is one platform for real estate agents, teams and brokerages: lead CRM with email and texting, transaction files with broker review, and built-in e-signing.">
${ICONS}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,500..800&family=Figtree:wght@400;500;600;700&display=swap">
<style>
:root{--black:#000;--paper:#eef0f3;--card:#fff;--ink:#151a20;--muted:#4e5966;--rule:#d6dbe1;--blue:#0099d7;--blue-ink:#0072a8;--slate:#2a3139}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{animation:none!important;transition:none!important}}
body{margin:0;background:var(--paper);color:var(--ink);font:16.5px/1.6 'Figtree',system-ui,-apple-system,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--blue-ink)}
:focus-visible{outline:2px solid var(--blue);outline-offset:3px}
.wrap{width:min(1180px,100% - 32px);margin:0 auto}
.disp{font-family:'Archivo','Arial Narrow',system-ui,sans-serif;font-stretch:118%;font-weight:800;letter-spacing:-.01em;line-height:1.02}

/* top bar: black, like the app */
.bar{background:var(--black);color:#fff;position:sticky;top:0;z-index:5}
.bar .wrap{display:flex;align-items:center;gap:14px;height:64px}
.brand{display:flex;align-items:center;gap:10px;color:#fff;text-decoration:none;font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:19px}
.bar nav{margin-left:auto;display:flex;align-items:center;gap:6px}
.bar nav a{color:#c9d1d9;text-decoration:none;font-weight:500;padding:8px 12px;border-radius:999px}
.bar nav a:hover{color:#fff}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:999px;padding:12px 22px;font:inherit;font-weight:600;cursor:pointer;text-decoration:none;white-space:nowrap}
.btn.blue{background:var(--blue);color:#fff}.btn.blue:hover{background:#0088c7}
.btn.line{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--ink)}.btn.line:hover{background:var(--ink);color:#fff}
.bar .btn{padding:9px 18px;gap:0}

/* hero: the strata. Three bars, the same proportions as the logo, carry the three products. */
.hero{background:var(--black);color:#fff;padding:64px 0 0;overflow:hidden}
.hero h1{font-size:clamp(44px,7.4vw,104px);margin:0;max-width:11ch}
.hero p.lede{font-size:clamp(17px,1.6vw,20px);color:#c9d1d9;max-width:34em;margin:26px 0 30px}
.hero .ctas{display:flex;gap:12px;flex-wrap:wrap}
.hero .btn.line{color:#fff;box-shadow:inset 0 0 0 1.5px #fff}.hero .btn.line:hover{background:#fff;color:#000}
.strata{margin-top:64px;display:grid;gap:10px}
.stratum{display:flex;align-items:center;gap:18px;height:74px;border-radius:10px 10px 0 0;padding:0 26px;text-decoration:none;color:inherit;transform-origin:left;animation:lay .7s cubic-bezier(.2,.7,.2,1) both}
.stratum b{font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:clamp(20px,2.4vw,30px)}
.stratum span{opacity:.8;font-size:15px}
.s1{width:100%;background:var(--blue);color:#fff;border-radius:10px}
.s2{width:76%;margin-left:12%;background:#f4f6f8;color:var(--ink);border-radius:10px;animation-delay:.12s}
.s3{width:52%;margin-left:24%;background:#5c636b;color:#fff;border-radius:10px 10px 0 0;animation-delay:.24s}
@keyframes lay{from{transform:scaleX(.2);opacity:0}to{transform:none;opacity:1}}
.stratum:hover b{text-decoration:underline;text-underline-offset:4px}

/* product sections */
section.layer{padding:96px 0 40px}
.layer .head{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:48px;align-items:end;margin-bottom:36px}
.layer h2{font-size:clamp(34px,4.4vw,58px);margin:0}
.layer .head p{margin:0;color:var(--muted);font-size:18px;max-width:36em}
.mark{display:inline-block;height:10px;border-radius:3px;margin-bottom:18px}
.shot{border-radius:12px;overflow:hidden;box-shadow:0 1px 2px rgba(16,24,40,.06),0 24px 60px -20px rgba(16,24,40,.35);background:#fff;border:1px solid var(--rule)}
.shot img{display:block;width:100%;height:auto}
.feats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:36px;margin-top:40px;padding:0;list-style:none}
.feats li{border-top:2px solid var(--ink);padding-top:14px}
.feats h3{font-size:17px;margin:0 0 6px}
.feats p{margin:0;color:var(--muted);font-size:15.5px}

/* pricing */
.pricing{padding:96px 0 20px}
.pricing h2{font-size:clamp(34px,4.4vw,58px);margin:0 0 12px}
.pricing .intro{color:var(--muted);font-size:18px;margin:0 0 40px;max-width:36em}
.plans{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:2px solid var(--ink)}
.plan{padding:28px 28px 32px;display:flex;flex-direction:column;align-items:flex-start}
.plan + .plan{border-left:1px solid var(--rule)}
#plan-team{background:var(--card)}
.plan h3{font-size:19px;margin:0 0 10px}
.plan .price{margin:0;display:flex;align-items:baseline;gap:6px}
.plan .price b{font-size:56px}
.plan .price span{color:var(--muted);font-weight:500}
.plan .seats{font-weight:600;margin:10px 0 4px}
.plan .blurb{color:var(--muted);margin:0 0 24px;flex:1}
.included{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 36px;margin:36px 0 0;padding:24px 0 0;border-top:1px solid var(--rule);list-style:none}
.included li{padding-left:26px;position:relative;color:var(--ink)}
.included li::before{content:"";position:absolute;left:2px;top:.45em;width:12px;height:7px;border-left:2px solid var(--blue);border-bottom:2px solid var(--blue);transform:rotate(-45deg)}
.included-h{font-weight:700;margin:36px 0 -20px}

/* walled off */
.walls{background:var(--card);border-top:1px solid var(--rule);border-bottom:1px solid var(--rule);margin-top:72px;padding:80px 0}
.walls .wrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:56px;align-items:center}
.walls h2{font-size:clamp(30px,3.6vw,46px);margin:0 0 16px}
.walls p{color:var(--muted);font-size:17.5px;margin:0 0 12px;max-width:34em}
.lots{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;aspect-ratio:3/2}
.lot{border:2px dashed #b9c1ca;border-radius:6px;display:grid;place-items:end start;padding:10px;color:var(--muted);font-size:13px;font-weight:600}
.lot.you{border:2.5px solid var(--ink);background:var(--paper);color:var(--ink);grid-row:span 2}

/* form */
.req{padding:96px 0 110px}
.req .wrap{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,6fr);gap:56px;align-items:start}
.req h2{font-size:clamp(34px,4.4vw,58px);margin:0 0 18px}
.req .side p{color:var(--muted);font-size:17.5px;max-width:28em}
form.card{background:var(--card);border:1px solid var(--rule);border-radius:14px;padding:30px;display:grid;grid-template-columns:1fr 1fr;gap:16px 18px;box-shadow:0 1px 2px rgba(16,24,40,.05)}
.f{display:flex;flex-direction:column;gap:6px;min-width:0}
.f.full{grid-column:1/-1}
.f label,.f legend{font-size:14px;font-weight:600}
.f input,.f select,.f textarea{font:inherit;font-size:16px;color:var(--ink);background:#fff;border:1px solid #c3cad2;border-radius:8px;padding:11px 12px;width:100%}
.f input:focus,.f select:focus,.f textarea:focus{outline:none;border-color:var(--blue);box-shadow:0 0 0 3px rgba(0,153,215,.18)}
.f textarea{min-height:96px;resize:vertical}
fieldset.f{border:0;padding:0;margin:0}
.choice{display:flex;gap:8px;flex-wrap:wrap}
.choice label{font-weight:500;display:flex;align-items:center;gap:8px;border:1px solid #c3cad2;border-radius:999px;padding:9px 16px;cursor:pointer}
.choice input{accent-color:var(--blue);width:auto;margin:0}
.choice label:has(input:checked){border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.formfoot{grid-column:1/-1;display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.formfoot small{color:var(--muted)}
.msg{grid-column:1/-1;border-radius:8px;padding:12px 14px;font-weight:500}
.msg.err{background:#fdecea;color:#a3271f}
.done{grid-column:1/-1;padding:24px 4px}
.done h3{font-family:'Archivo',sans-serif;font-stretch:118%;font-size:28px;margin:0 0 8px}
.done p{color:var(--muted);margin:0}

footer{background:var(--black);color:#9aa4ae;padding:34px 0;font-size:14px}
footer .wrap{display:flex;gap:16px;align-items:center;flex-wrap:wrap}
footer a{color:#c9d1d9}

@media (max-width:420px){.bar .btn .long{display:none}}
@media (max-width:860px){
  .layer .head,.walls .wrap,.req .wrap{grid-template-columns:1fr;gap:20px}
  .feats{grid-template-columns:1fr;gap:22px}
  .plans{grid-template-columns:1fr}.plan + .plan{border-left:0;border-top:1px solid var(--rule)}.included{grid-template-columns:1fr}
  .bar nav .hide-sm{display:none}
  .bar .wrap{height:58px;gap:8px}.brand{font-size:17px}.bar nav{gap:2px}.bar nav a{padding:8px 8px}.bar .btn{padding:8px 14px;font-size:14.5px}
  .stratum{height:62px;padding:0 16px;gap:12px}.stratum span{display:none}
  .s2{width:84%;margin-left:8%}.s3{width:64%;margin-left:18%}
  form.card{grid-template-columns:1fr;padding:20px}
  section.layer{padding-top:68px}
}
</style></head>
<body>
<header class="bar"><div class="wrap">
  <a class="brand" href="/">${LOGO()}Groundwork</a>
  <nav><a class="hide-sm" href="#crm">CRM</a><a class="hide-sm" href="#transactions">Transactions</a><a class="hide-sm" href="#signings">Signings</a><a class="hide-sm" href="#pricing">Pricing</a><a href="/login">Sign in</a><a class="btn blue" href="#request">Request<span class="long">&nbsp;a demo</span></a></nav>
</div></header>

<main>
<section class="hero"><div class="wrap">
  <h1 class="disp">Every deal, from first call to closed file.</h1>
  <p class="lede">Groundwork is one place for real estate agents, teams and brokerages to work leads, run transactions and get documents signed. No stack of separate tools to pay for and stitch together.</p>
  <div class="ctas"><a class="btn blue" href="#request">Request a demo</a><a class="btn line" href="#request" data-kind="signup">Get an account</a></div>
  <div class="strata" aria-label="What’s inside">
    <a class="stratum s1" href="#crm"><b>CRM</b><span>Leads, follow-up, email and texts</span></a>
    <a class="stratum s2" href="#transactions"><b>Transactions</b><span>Checklists, broker review, key dates</span></a>
    <a class="stratum s3" href="#signings"><b>Signings</b><span>E-signatures built in</span></a>
  </div>
</div></section>

<section class="layer" id="crm"><div class="wrap">
  <div class="head"><div><span class="mark" style="width:96px;background:var(--blue)"></span><h2 class="disp">Work every lead the same day.</h2></div>
  <p>New leads land with a speed-to-lead clock, smart lists sort who to call next, and every call, text, email and note sits on one timeline.</p></div>
  <div class="shot"><img src="/assets/home/crm.jpg" alt="Groundwork dashboard showing new leads, tasks due, speed to lead and unread messages" width="2040" height="1230" loading="lazy"></div>
  <ul class="feats">
    <li><h3>Email from your own inbox</h3><p>Connect Outlook or Gmail. Send, schedule and see opens and clicks, and replies show up on the lead.</p></li>
    <li><h3>Action plans that run themselves</h3><p>Drip calls, texts and emails by day. Mark steps to send automatically, and they go out on time.</p></li>
    <li><h3>Website leads, straight in</h3><p>Give your site or lead source an API key and leads arrive tagged with their source and assigned agent.</p></li>
  </ul>
</div></section>

<section class="layer" id="transactions"><div class="wrap">
  <div class="head"><div><span class="mark" style="width:72px;background:var(--ink)"></span><h2 class="disp">Files your broker can actually review.</h2></div>
  <p>Open a transaction from a deal and get the right checklist for the side. Agents upload, the broker approves or sends back, and nothing gets lost.</p></div>
  <div class="shot"><img src="/assets/home/tx.jpg" alt="A transaction file with a document checklist, details, key dates and history" width="1440" height="900" loading="lazy"></div>
  <ul class="feats">
    <li><h3>A review queue for the broker</h3><p>Every upload waits for approval, with a clock on how long it’s been sitting.</p></li>
    <li><h3>Key dates become tasks</h3><p>Inspection, appraisal and close of escrow land on the agent’s list the day they’re due.</p></li>
    <li><h3>Records kept, not deleted</h3><p>Every version and every approval is stamped and kept, so your files hold up at audit time.</p></li>
  </ul>
</div></section>

<section class="layer" id="signings"><div class="wrap">
  <div class="head"><div><span class="mark" style="width:48px;background:#5c636b"></span><h2 class="disp">Send it, sign it, file it.</h2></div>
  <p>Drag signature, initials and date fields onto the page, set the signing order, and send several documents in one request.</p></div>
  <div class="shot"><img src="/assets/home/sign.jpg" alt="Signature, date and initials fields placed for a tenant and landlord on a lease letter of intent" width="2160" height="1350" loading="lazy"></div>
  <ul class="feats">
    <li><h3>Signers prove who they are</h3><p>Each signer gets a one-time code by email before they can sign, and it’s recorded on the certificate.</p></li>
    <li><h3>Works on any phone</h3><p>Clients don’t need an account. They open the email, confirm the code and sign.</p></li>
    <li><h3>Signed copies file themselves</h3><p>Finished documents drop into the transaction checklist with a completion certificate attached.</p></li>
  </ul>
</div></section>

<section class="pricing" id="pricing"><div class="wrap">
  <h2 class="disp">One price for all three.</h2>
  <p class="intro">CRM, transactions and signings come in every plan. Pick the plan that fits how many people log in.</p>
  <div class="plans">
  ${PLANS.map(planCol).join('\n  ')}
  </div>
  <p class="included-h">Every plan includes</p>
  <ul class="included">
    <li>Lead CRM with smart lists, tasks and action plans</li>
    <li>Email from your own Outlook or Gmail, with opens and clicks</li>
    <li>Email blasts and automatic follow-up emails</li>
    <li>Transaction checklists with broker review</li>
    <li>E-signing with signing order and identity codes</li>
    <li>Your own private workspace and team permissions</li>
  </ul>
</div></section>

<section class="walls"><div class="wrap">
  <div><h2 class="disp">Your company, walled off.</h2>
  <p>Every company on Groundwork gets its own workspace: its own logins, leads, files, email connections and signing links. Nobody outside your company can see your data, including other brokerages and Groundwork staff.</p>
  <p>You decide who on your team sees what, by team and by residential or commercial side.</p></div>
  <div class="lots" aria-hidden="true"><div class="lot you">Your company</div><div class="lot"></div><div class="lot"></div><div class="lot"></div><div class="lot"></div></div>
</div></section>

<section class="req" id="request"><div class="wrap">
  <div class="side"><h2 class="disp">See it with your own deals.</h2>
  <p>Tell us a little about your business. We’ll set up a walkthrough, or get your company’s account ready if you’re set to start.</p></div>
  <form class="card" id="req-form" novalidate>
    <fieldset class="f full"><legend>I’d like</legend>
      <div class="choice"><label><input type="radio" name="kind" value="demo" checked> A demo</label><label><input type="radio" name="kind" value="signup"> An account</label></div>
    </fieldset>
    <div class="f"><label for="r-name">Your name</label><input id="r-name" name="name" autocomplete="name" required></div>
    <div class="f"><label for="r-email">Email</label><input id="r-email" name="email" type="email" autocomplete="email" required></div>
    <div class="f"><label for="r-phone">Phone</label><input id="r-phone" name="phone" type="tel" autocomplete="tel"></div>
    <div class="f"><label for="r-company">Company or team name</label><input id="r-company" name="company" autocomplete="organization"></div>
    <div class="f full"><label for="r-plan">Plan</label><select id="r-plan" name="plan"><option value="">Not sure yet</option>${PLANS.map((p) => `<option value="${p.id}">${p.name} — $${p.price}/month</option>`).join('')}</select></div>
    <div class="f"><label for="r-who">I’m a</label><select id="r-who" name="who"><option>Solo agent</option><option>Team</option><option selected>Brokerage</option><option>Other</option></select></div>
    <div class="f"><label for="r-size">How many agents?</label><select id="r-size" name="size"><option value="1">Just me</option><option value="2-5">2–5</option><option value="6-20">6–20</option><option value="21-50">21–50</option><option value="50+">More than 50</option></select></div>
    <div class="f full"><label for="r-msg">Anything we should know? <span style="font-weight:400;color:var(--muted)">(optional)</span></label><textarea id="r-msg" name="message" placeholder="What you use today, what you want to move off of, timing…"></textarea></div>
    <div class="hp" aria-hidden="true"><label for="r-site">Leave this empty</label><input id="r-site" name="company_site" tabindex="-1" autocomplete="off"></div>
    <div class="msg err" id="req-err" role="alert" hidden></div>
    <div class="formfoot"><button class="btn blue" type="submit" id="req-send">Send request</button><small>We’ll reply by email, usually within one business day.</small></div>
  </form>
</div></section>
</main>

<footer><div class="wrap">${LOGO(20)}<span>Groundwork</span><span style="margin-left:auto"><a href="/login">Sign in</a></span></div></footer>

<script>
(function(){
  var f=document.getElementById('req-form'),err=document.getElementById('req-err'),btn=document.getElementById('req-send');
  document.querySelectorAll('[data-kind]').forEach(function(a){a.addEventListener('click',function(){var r=f.querySelector('input[value="'+a.dataset.kind+'"]');if(r)r.checked=true;if(a.dataset.plan){f.plan.value=a.dataset.plan;f.size.value=a.dataset.size;f.who.value=a.dataset.plan==='solo'?'Solo agent':a.dataset.plan==='team'?'Team':'Brokerage';}});});
  f.addEventListener('submit',function(e){
    e.preventDefault();err.hidden=true;
    var d={};new FormData(f).forEach(function(v,k){d[k]=v;});
    if(!d.name.trim()){err.textContent='Add your name.';err.hidden=false;f.name.focus();return;}
    if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(d.email.trim())){err.textContent='Add a valid email so we can reply.';err.hidden=false;f.email.focus();return;}
    btn.disabled=true;btn.textContent='Sending…';
    fetch('/api/auth/request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})
      .then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j};});})
      .then(function(x){
        if(!x.ok)throw new Error(x.j.error||'That didn’t send. Try again.');
        var demo=d.kind!=='signup';
        f.innerHTML='<div class="done" id="req-done" tabindex="-1"><h3>Request sent.</h3><p>Thanks, '+d.name.trim().split(' ')[0].replace(/[<>&"]/g,'')+'. We’ll email '+d.email.trim().replace(/[<>&"]/g,'')+(demo?' to set up your demo.':' to get your account ready.')+'</p></div>';
        document.getElementById('req-done').focus();
      })
      .catch(function(e2){err.textContent=e2.message;err.hidden=false;btn.disabled=false;btn.textContent='Send request';});
  });
})();
</script>
</body></html>`;
}
