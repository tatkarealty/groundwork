// The public home page at groundhq.app for signed-out visitors: what Groundwork is, how it
// works, what it costs, and a form to request a demo or an account (requests land on Platform).
import ICONS from './icons.gen.mjs';
import { PLANS, COMMERCIAL } from '../../src/plans.js';

const MARKS = { solo: 48, team: 72, brokerage: 96 };
const SIZE = { solo: '1', team: '6-20', brokerage: '21-50' };
const planCol = (p) => `<div class="plan${p.id === 'team' ? ' pop' : ''}" id="plan-${p.id}">
    ${p.id === 'team' ? '<span class="badge">Built for teams</span>' : ''}
    <span class="mark" style="width:${MARKS[p.id]}px;background:${p.id === 'team' ? 'var(--blue)' : p.id === 'brokerage' ? 'var(--ink)' : '#8a939c'}"></span>
    <h3>${p.name}</h3>
    <p class="price"><b class="disp">$${p.price}</b><span>/month</span></p>
    <p class="seats">${p.users === 1 ? '1 user' : `Up to ${p.users} users`}${p.extra ? `, then $${p.extra}/month per additional user` : ''}</p>
    <p class="blurb">${p.blurb}</p>
    <a class="btn ${p.id === 'team' ? 'blue' : 'line'}" href="#request" data-kind="signup" data-plan="${p.id}" data-size="${SIZE[p.id]}">Start free trial</a>
  </div>`;

const LOGO = (s = 28) => `<svg width="${s}" height="${s}" viewBox="0 0 26 26" aria-hidden="true"><rect x="1" y="3" width="24" height="5" rx="1.5" fill="#0099d7"/><rect x="4" y="10.5" width="18" height="5" rx="1.5" fill="#f4f6f8"/><rect x="7" y="18" width="12" height="5" rx="1.5" fill="#f4f6f8" opacity="0.45"/></svg>`;
// Line icons for the feature grid (24px, stroke).
const I = {
  inbox: 'M4 13h4l2 3h4l2-3h4M5 5h14l1 8v6H4v-6z', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  plan: 'M5 4v16M5 5h11l-2 4 2 4H5', link: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1', cal: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',
  folder: 'M3 6h6l2 2h10v11H3z', check: 'M5 12l4 4 10-10', pen: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  people: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 6', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
};
const icon = (k) => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[k]}"/></svg>`;

const FEATURES = [
  ['inbox', 'Leads land in one inbox', 'Website, Zillow, open houses and your own pages, tagged by source and assigned by your rules.'],
  ['list', 'Smart lists', 'A “Call today” list that only shows who’s due, plus keep-in-touch lists on the right cadence.'],
  ['mail', 'Email from your own inbox', 'Connect Outlook or Gmail. Opens, clicks and replies show on the lead.'],
  ['plan', 'Action plans', 'Calls, texts and emails scheduled by day. Automatic emails go out on their own.'],
  ['link', 'Lead pages & QR codes', 'Link-in-bio pages and open-house sign-ins that drop leads straight into your CRM.'],
  ['cal', 'Booking links', 'Clients pick a time. It lands on your calendar with a confirmation for both of you.'],
  ['folder', 'Transaction files', 'The right checklist for each side, key dates that become tasks, and records kept for audits.'],
  ['check', 'Broker review', 'Approve or send back each document in-house, or email a review link to an outside broker.'],
  ['pen', 'Built-in e-signing', 'Signing order, identity checks, several documents in one request and a completion certificate.'],
  ['people', 'Teams & permissions', 'Owners, team leads and agents each see what they should, team by team.'],
  ['bolt', 'Webhooks & lead API', 'Send website leads in, and new leads, bookings and signings out to Zapier.'],
  ['lock', 'Your own private workspace', 'Each company gets its own private space: logins, leads, files and signing links.'],
];

const STEPS = [
  ['Leads come to you', 'Share a lead page in your bio and a booking link in your emails. Whoever fills one out lands in People with their source, your follow-up plan started and a task on your list.', ['phone-lead.jpg', 'phone-book.jpg'], 'phones', ''],
  ['Know exactly who to call', 'Smart lists sort your database every morning: hot leads, new leads, people who came back, clients who need an update. Reach out, and they drop off until they’re due again.', ['smart.jpg'], 'wide', 'Smart lists showing new leads to call'],
  ['Work every lead from one page', 'Notes, calls, texts and emails on one timeline, with tasks, appointments and deals beside them. Templates fill in names and details for you.', ['lead.jpg'], 'wide', 'A lead page with history, details and tasks'],
  ['Open the file and get it reviewed', 'Start a transaction from the deal and get the checklist for that side. Upload documents and your broker approves or sends them back — even a broker who isn’t on Groundwork.', ['tx.jpg', 'phone-review.jpg'], 'combo', 'A transaction checklist'],
  ['Send it, sign it, file it', 'Drag signature, initials and date fields onto the page, set the signing order and send. Signed copies drop back into the transaction file.', ['sign.jpg'], 'wide', 'Placing signature fields for a tenant and a landlord'],
];
const stepHtml = ([title, text, imgs, kind, alt], i) => `<div class="step${i % 2 ? ' flip' : ''}">
    <div class="step-t"><span class="num disp" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><h3 class="disp">${title}</h3><p>${text}</p></div>
    <div class="step-v ${kind}">${kind === 'phones' ? imgs.map((f, j) => `<div class="phone p${j}"><img src="/assets/home/${f}" alt="${j ? 'Booking page' : 'Lead page'} on a phone" width="780" height="1560" loading="lazy"></div>`).join('')
      : kind === 'combo' ? `<div class="shot"><img src="/assets/home/${imgs[0]}" alt="${alt}" width="1440" height="900" loading="lazy"></div><div class="phone over"><img src="/assets/home/${imgs[1]}" alt="A broker reviewing documents on a phone" width="780" height="1560" loading="lazy"></div>`
      : `<div class="shot"><img src="/assets/home/${imgs[0]}" alt="${alt}" width="${imgs[0] === 'sign.jpg' ? 2160 : 2040}" height="${imgs[0] === 'sign.jpg' ? 1350 : 1230}" loading="lazy"></div>`}</div>
  </div>`;

const FAQ = [
  ['Can anyone else see my leads?', 'No. Every company on Groundwork has its own private workspace — its own logins, leads, files, email connections and signing links. Other companies can’t see your data.'],
  ['Can I bring my contacts from another CRM?', 'Yes. Export your contacts as a CSV from your current CRM and import them under Admin → Import / Export.'],
  ['My broker isn’t on Groundwork. Can they still review my files?', 'Yes. Send the documents for outside review and your broker gets an email link to approve or send back each one, with no account needed. Their decisions show up on your transaction.'],
  ['How do e-signatures work?', 'Each signer gets a link and confirms who they are before signing. Every signed document comes with a completion certificate showing who signed, when, and how they were verified.'],
  ['Does it work on my phone?', 'Yes. Groundwork runs in your phone’s browser — nothing to install — and the pages your clients see (lead pages, booking links and signing) are built for phones first.'],
  ['Can it connect to my website or other tools?', 'Yes. Send website leads in with an API key, and send new leads, bookings, transactions and finished signings out to Zapier or any tool that accepts webhooks.'],
];

export function homePage({ billing = false } = {}) {
  return `<!doctype html>
<html lang="en"><head><script>document.documentElement.classList.add('js')</script><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Groundwork — CRM, transactions and e-signing for real estate</title>
<meta name="description" content="Groundwork is one platform for real estate agents, teams and brokerages: lead CRM with email, smart lists and booking links, transaction files with broker review, and built-in e-signing.">
${ICONS}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,500..800&family=Figtree:wght@400;500;600;700&display=swap">
<style>
:root{--black:#000;--paper:#e5e5e5;--card:#fff;--ink:#151a20;--muted:#4e5966;--rule:#d0d4d9;--blue:#0099d7;--blue-ink:#0072a8}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--paper);color:var(--ink);font:16.5px/1.6 'Figtree',system-ui,-apple-system,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased;overflow-x:hidden}
a{color:var(--blue-ink)}
img{max-width:100%}
:focus-visible{outline:2px solid var(--blue);outline-offset:3px}
.wrap{width:min(1180px,100% - 32px);margin:0 auto}
.disp{font-family:'Archivo','Arial Narrow',system-ui,sans-serif;font-stretch:118%;font-weight:800;letter-spacing:-.01em;line-height:1.02}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:999px;padding:13px 24px;font:inherit;font-weight:600;cursor:pointer;text-decoration:none;white-space:nowrap}
.btn.blue{background:var(--blue);color:#fff}.btn.blue:hover{background:#0088c7}
.btn.line{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--ink)}.btn.line:hover{background:var(--ink);color:#fff}
.btn.ghost-w{color:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.7)}.btn.ghost-w:hover{background:#fff;color:#000}
h2.sec{font-size:clamp(34px,4.6vw,60px);margin:0}
.lead-in{color:var(--muted);font-size:18.5px;max-width:38em;margin:16px 0 0}

/* top bar */
.bar{background:var(--black);color:#fff;position:sticky;top:0;z-index:20}
.bar .wrap{display:flex;align-items:center;gap:14px;height:64px}
.brand{display:flex;align-items:center;gap:10px;color:#fff;text-decoration:none;font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:19px}
.bar nav{margin-left:auto;display:flex;align-items:center;gap:4px}
.bar nav a{color:#c9d1d9;text-decoration:none;font-weight:500;padding:8px 12px;border-radius:999px}
.bar nav a:hover{color:#fff}
.bar nav .btn{padding:9px 18px;gap:0;color:#fff}

/* hero: copy on the left, the product layered on the right */
.hero{background:var(--black);color:#fff;padding:72px 0 0;overflow:hidden;position:relative}
.hero .top{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:40px;align-items:center}
.hero h1{font-size:clamp(44px,5.4vw,78px);margin:0}
.hero .tag{display:inline-flex;align-items:center;gap:10px;margin:0 0 22px;padding:7px 16px 7px 12px;border-radius:999px;border:1px solid #2e353c;background:#0b0d10;color:#e6ebf0;font-weight:600;font-size:15px}
.hero .tdot{width:9px;height:9px;border-radius:50%;background:var(--blue);box-shadow:0 0 0 4px rgba(0,153,215,.22)}
.trial-note{display:inline-block;background:var(--card);border:1px solid var(--rule);border-left:4px solid var(--blue);border-radius:10px;padding:12px 18px;margin:-20px 0 40px;color:var(--muted)}
.trial-note b{color:var(--ink)}
.hero .lede{font-size:clamp(17px,1.6vw,20px);color:#c9d1d9;max-width:32em;margin:24px 0 30px}
.hero .ctas{display:flex;gap:12px;flex-wrap:wrap}
.hero .fine{color:#8b95a0;font-size:14px;margin:18px 0 0}
.stack{position:relative;height:540px}
.stack .base{position:absolute;left:60px;top:10px;width:820px;border-radius:14px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.55);border:1px solid #2a2f35;transform:perspective(1600px) rotateY(-9deg) rotateX(3deg);transform-origin:left center}
.stack .base img{display:block;width:100%;height:auto}
.stack .phone{position:absolute;left:0;bottom:-40px;width:200px}
.stack .card{position:absolute;background:#fff;color:var(--ink);border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.45);padding:12px 16px;display:flex;gap:12px;align-items:center;white-space:nowrap}
.stack .base{z-index:1}.stack .phone{z-index:2}.stack .card{z-index:3}
.stack .c1{left:250px;top:390px}
.stack .c2{left:170px;top:40px}
.stack .card b{display:block;font-size:14.5px}.stack .card div span{color:var(--muted);font-size:13px}
.dot{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;color:#fff;flex:none;font-weight:700}
@media (prefers-reduced-motion:no-preference){.stack .card{animation:rise .8s cubic-bezier(.2,.7,.2,1) both}.stack .c1{animation-delay:.5s}.stack .c2{animation-delay:.9s}}
@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.strata{display:grid;gap:8px;margin-top:56px;position:relative;z-index:2}
.stratum{display:flex;align-items:center;gap:18px;height:64px;padding:0 24px;text-decoration:none;color:inherit}
.stratum b{font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:clamp(19px,2.2vw,26px)}
.stratum span{opacity:.8;font-size:15px}
.s1{width:100%;background:var(--blue);color:#fff;border-radius:10px}
.s2{width:76%;margin-left:12%;background:#f4f6f8;color:var(--ink);border-radius:10px}
.s3{width:52%;margin-left:24%;background:#5c636b;color:#fff;border-radius:10px 10px 0 0}
.stratum:hover b{text-decoration:underline;text-underline-offset:4px}

/* phone frames */
.phone{background:#0b0d10;border-radius:30px;padding:8px;box-shadow:0 24px 60px rgba(16,24,40,.35)}
.phone img{display:block;width:100%;height:auto;border-radius:23px;aspect-ratio:1/2;object-fit:cover;object-position:top}

/* marquee */
.marquee{background:var(--blue);color:#fff;overflow:hidden;white-space:nowrap}
.marquee .track{display:inline-flex;padding:16px 0;font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:700;font-size:20px}
.marquee .track span{padding:0 22px;position:relative}
.marquee .track span::after{content:"";position:absolute;right:-4px;top:50%;width:8px;height:8px;margin-top:-4px;border-radius:2px;background:rgba(255,255,255,.55)}
@media (prefers-reduced-motion:no-preference){.marquee .track{animation:slide 40s linear infinite}}
@keyframes slide{to{transform:translateX(-50%)}}

/* sound familiar */
.pain{padding:96px 0 40px}
.pain .wrap{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:56px;align-items:start}
.pains{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:0;padding:0;list-style:none}
.pains li{background:var(--card);border:1px solid var(--rule);border-radius:14px;padding:20px 22px}
.pains b{display:block;font-size:17px;margin-bottom:6px}
.pains s{color:#8a939c;text-decoration-thickness:2px}
.pains p{margin:0;color:var(--muted);font-size:15.5px}

/* who it's for */
.who{padding:56px 0 30px}
.who-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:2px solid var(--ink);margin-top:36px}
.who-grid > div{padding:26px 26px 6px}
.who-grid > div + div{border-left:1px solid var(--rule)}
.who-grid h3{margin:0 0 8px;font-size:20px}
.who-grid p{margin:0 0 12px;color:var(--muted)}
.who-grid ul{margin:0;padding:0 0 0 18px}
.who-grid li{margin:4px 0}

/* how it works */
.how{padding:96px 0 40px}
.steps{margin-top:28px}
.step{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:56px;align-items:center;padding:56px 0;border-top:1px solid var(--rule)}
.step.flip .step-t{order:2}
.step .num{display:block;font-size:64px;color:var(--blue);line-height:1;margin-bottom:12px}
.step h3{font-size:clamp(28px,3vw,40px);margin:0 0 12px}
.step p{margin:0;color:var(--muted);font-size:17.5px;max-width:30em}
.shot{border-radius:14px;overflow:hidden;background:#fff;border:1px solid var(--rule);box-shadow:0 1px 2px rgba(16,24,40,.06),0 24px 60px -20px rgba(16,24,40,.35)}
.shot img{display:block;width:100%;height:auto}
.step-v{position:relative;min-width:0}
.step-v.phones{display:flex;justify-content:center;gap:28px}
.step-v.phones .phone{width:min(240px,44%)}
.step-v.phones .p1{margin-top:60px}
.step-v.combo{padding-bottom:40px}
.step-v.combo .shot{width:86%}
.step-v .over{position:absolute;right:0;bottom:0;width:min(190px,30%)}

/* features */
.feat{background:var(--black);color:#fff;padding:96px 0}
.feat .lead-in{color:#aab3bd}
.grid12{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;background:#262b31;border:1px solid #262b31;border-radius:16px;overflow:hidden;margin-top:44px}
.grid12 > div{background:#0b0d10;padding:24px 22px 26px}
.grid12 svg{color:var(--blue)}
.grid12 h3{font-size:16.5px;margin:12px 0 6px}
.grid12 p{margin:0;color:#9aa4ae;font-size:14.5px}

/* what's next */
.next{padding:96px 0 20px}
.road{list-style:none;margin:44px 0 0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;position:relative}
.road::before{content:"";position:absolute;left:0;right:0;top:15px;border-top:2px dashed #b9c1ca}
.road li{position:relative;padding-top:44px}
.road li::before{content:"";position:absolute;top:6px;left:0;width:20px;height:20px;border-radius:50%;background:var(--paper);border:3px solid var(--blue);box-shadow:0 0 0 5px var(--paper)}
.road .card{background:var(--card);border:1px solid var(--rule);border-radius:14px;padding:22px 22px 24px;height:100%}
.road .soon{display:inline-block;font-size:12.5px;font-weight:700;color:var(--blue-ink);background:#e6f5fc;border-radius:999px;padding:3px 10px;margin-bottom:12px}
.road h3{font-size:19px;margin:0 0 8px;line-height:1.3}
.road p{margin:0;color:var(--muted);font-size:15.5px}
.next .fineprint{margin-top:18px}
@media (max-width:860px){.road{grid-template-columns:1fr;gap:14px;padding-left:34px}.road::before{left:9px;right:auto;top:0;bottom:0;border-top:0;border-left:2px dashed #b9c1ca}.road li{padding-top:0}.road li::before{left:-34px;top:22px}}

/* cost comparison */
.cost{padding:96px 0 30px}
.cost .wrap{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:56px;align-items:start}
.vs{display:grid;grid-template-columns:1fr 1fr;border-radius:16px;overflow:hidden;border:1px solid var(--rule);background:var(--card)}
.vs > div{padding:24px}
.vs .them{background:#f3f4f6}
.vs h3{margin:0 0 14px;font-size:15px;color:var(--muted);font-weight:600}
.vs ul{list-style:none;margin:0;padding:0}
.vs li{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid var(--rule);font-size:15px}
.vs li span:last-child{font-weight:600;white-space:nowrap}
.vs .us li span:last-child{color:#1e7a50}
.vs .total{display:flex;justify-content:space-between;align-items:baseline;margin-top:14px}
.vs .total b{font-size:30px}
.vs .them .total b{color:#a3271f}
.vs .us .total b{color:var(--blue-ink)}
.fineprint{color:var(--muted);font-size:13px;margin:12px 0 0}

/* pricing */
.pricing{padding:96px 0 20px}
.pricing .intro{color:var(--muted);font-size:18px;margin:12px 0 40px;max-width:36em}
.plans{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:2px solid var(--ink)}
.plan{padding:28px 28px 32px;display:flex;flex-direction:column;align-items:flex-start;position:relative}
.plan + .plan{border-left:1px solid var(--rule)}
.plan.pop{background:var(--card)}
.badge{position:absolute;top:-14px;left:28px;background:var(--blue);color:#fff;font-size:12.5px;font-weight:700;border-radius:999px;padding:4px 12px}
.mark{display:inline-block;height:10px;border-radius:3px;margin-bottom:18px}
.plan h3{font-size:19px;margin:0 0 10px}
.plan .price{margin:0;display:flex;align-items:baseline;gap:6px}
.plan .price b{font-size:56px}
.plan .price span{color:var(--muted);font-weight:500}
.plan .seats{font-weight:600;margin:10px 0 4px}
.plan .blurb{color:var(--muted);margin:0 0 24px;flex:1}
.addon{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:28px;align-items:center;margin-top:28px;padding:22px 26px;border:1.5px dashed #b9c1ca;border-radius:14px}
.addon h3{margin:8px 0 4px;font-size:19px}
.addon p{margin:0;color:var(--muted);font-size:15.5px}
.addon .soon{display:inline-block;font-size:12.5px;font-weight:700;color:var(--blue-ink);background:#e6f5fc;border-radius:999px;padding:3px 10px}
.addon ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.addon li{background:var(--card);border:1px solid var(--rule);border-radius:10px;padding:10px 14px;display:flex;flex-direction:column}
.addon li span{color:var(--muted);font-size:14px}
.addon li b{font-size:20px}
.addon li small{font-size:13px;font-weight:500;color:var(--muted)}
@media (max-width:860px){.addon{grid-template-columns:1fr;gap:16px;padding:18px}}
@media (max-width:480px){.addon ul{grid-template-columns:1fr}}
.included-h{font-weight:700;margin:40px 0 14px}
.included{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 36px;margin:0;padding:0;list-style:none}
.included li{padding-left:26px;position:relative}
.included li::before{content:"";position:absolute;left:2px;top:.45em;width:12px;height:7px;border-left:2px solid var(--blue);border-bottom:2px solid var(--blue);transform:rotate(-45deg)}

/* privacy */
.walls{background:var(--card);border-block:1px solid var(--rule);margin-top:72px;padding:80px 0}
.walls .wrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:56px;align-items:center}
.walls h2{font-size:clamp(30px,3.6vw,46px);margin:0 0 16px}
.walls p{color:var(--muted);font-size:17.5px;margin:0 0 12px;max-width:34em}
.lots{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:1fr 1fr;gap:10px;aspect-ratio:3/2}
.lot{border:2px dashed #b9c1ca;border-radius:6px}
.lot.you{border:2.5px solid var(--ink);background:var(--paper);grid-row:span 2;display:flex;align-items:flex-end;padding:12px;font-weight:700}

/* founder */
.founder{padding:96px 0 40px}
.founder .wrap{display:grid;grid-template-columns:auto minmax(0,1fr);gap:48px;align-items:center;max-width:960px}
.mono{width:140px;height:140px;border-radius:50%;background:var(--black);color:#fff;display:grid;place-items:center;font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:48px;position:relative}
.mono img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}
.mono::after{content:"";position:absolute;inset:-8px;border-radius:50%;border:2px solid var(--blue)}
.founder blockquote{margin:0;font-size:clamp(20px,2.2vw,26px);line-height:1.4;font-weight:600}
.founder .by{margin:16px 0 0;color:var(--muted)}
.founder .by b{color:var(--ink)}

/* faq */
.faq{padding:80px 0 30px}
.faq .wrap{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:56px;align-items:start}
.faq details{border-bottom:1px solid var(--rule);padding:4px 0}
.faq summary{list-style:none;cursor:pointer;font-weight:700;font-size:17.5px;padding:16px 36px 16px 0;position:relative}
.faq summary::-webkit-details-marker{display:none}
.faq summary::after{content:"+";position:absolute;right:4px;top:12px;font-size:24px;font-weight:500;color:var(--blue-ink);transition:transform .2s}
.faq details[open] summary::after{transform:rotate(45deg)}
.faq details p{margin:0 0 18px;color:var(--muted);max-width:44em}

/* request form */
.req{padding:96px 0 110px}
.req .wrap{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,6fr);gap:56px;align-items:start}
.req h2{font-size:clamp(34px,4.4vw,58px);margin:0 0 18px}
.req .side p{color:var(--muted);font-size:17.5px;max-width:28em}
form.card{background:var(--card);border:1px solid var(--rule);border-radius:16px;padding:30px;display:grid;grid-template-columns:1fr 1fr;gap:16px 18px;box-shadow:0 1px 2px rgba(16,24,40,.05)}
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


/* sign-up dialog */
dialog.su{border:0;border-radius:18px;padding:0;width:min(520px,100% - 24px);max-height:calc(100% - 24px);background:var(--card);color:var(--ink);box-shadow:0 40px 100px rgba(0,0,0,.45)}
dialog.su::backdrop{background:rgba(5,8,12,.62);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
@media (prefers-reduced-motion:no-preference){dialog.su[open]{animation:pop .35s cubic-bezier(.2,.7,.2,1)}dialog.su[open]::backdrop{animation:fade .3s}}
@keyframes pop{from{opacity:0;transform:translateY(16px) scale(.98)}to{opacity:1;transform:none}}
@keyframes fade{from{opacity:0}}
.su form{padding:26px 26px 24px;display:grid;gap:14px}
.su-head{display:flex;justify-content:space-between;align-items:start;gap:12px}
.su h2{font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:28px;line-height:1.05;margin:0}
.su .x{background:none;border:0;font-size:26px;line-height:1;cursor:pointer;color:var(--muted);padding:2px 6px;border-radius:8px}
.su .x:hover{background:#eef0f2}
.su .sub{margin:-6px 0 2px;color:var(--muted)}
.su-plans{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.su-plans label{border:1.5px solid #c3cad2;border-radius:12px;padding:10px 12px;cursor:pointer;display:block;font-size:14px;line-height:1.3}
.su-plans label b{display:block;font-size:15px}
.su-plans label span{color:var(--muted)}
.su-plans input{position:absolute;opacity:0;pointer-events:none}
.su-plans label:has(input:checked){border-color:var(--blue);box-shadow:inset 0 0 0 1px var(--blue);background:#f2fafe}
.su-plans label:has(input:focus-visible){outline:2px solid var(--blue);outline-offset:2px}
.su .two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.su .agree{display:flex;gap:10px;align-items:flex-start;font-size:14.5px;color:var(--muted)}
.su .agree input{margin-top:3px;accent-color:var(--blue);width:18px;height:18px;flex:none}
.su .go{width:100%;padding:14px}
.su .note{font-size:13px;color:var(--muted);text-align:center;margin:-4px 0 0}
@media (max-width:560px){.su-plans,.su .two{grid-template-columns:1fr}.su form{padding:22px 18px}}

/* footer */
footer{background:var(--black);color:#9aa4ae;padding:56px 0 34px;font-size:14.5px}
footer .cols{display:grid;grid-template-columns:2fr 1fr 1fr;gap:32px}
footer h4{color:#fff;margin:0 0 10px;font-size:14px}
footer .cols a{color:#c9d1d9;text-decoration:none;display:block;padding:3px 0}
footer .cols a.brand{display:flex;color:#fff}
footer a:hover{color:#fff}
footer .legal{border-top:1px solid #23282e;margin-top:36px;padding-top:18px;font-size:13px}

@media (max-width:980px){
  .hero .top{grid-template-columns:1fr}
  .stack{height:440px;margin-top:10px}
  .stack .base{width:680px}
  .stack .phone{width:170px}
  .stack .c1{top:330px}
}
@media (max-width:860px){
  .pain .wrap,.cost .wrap,.walls .wrap,.req .wrap,.faq .wrap{grid-template-columns:1fr;gap:24px}
  .pains{grid-template-columns:1fr}
  .who-grid{grid-template-columns:1fr}.who-grid > div + div{border-left:0;border-top:1px solid var(--rule)}
  .step,.step.flip{grid-template-columns:1fr;gap:28px;padding:40px 0}.step.flip .step-t{order:0}
  .grid12{grid-template-columns:1fr 1fr}
  .plans{grid-template-columns:1fr}.plan + .plan{border-left:0;border-top:1px solid var(--rule)}.plan.pop{margin-top:14px}
  .included{grid-template-columns:1fr}
  .founder .wrap{grid-template-columns:1fr;gap:28px}
  .bar nav .hide-sm{display:none}
  .bar .wrap{height:58px;gap:8px}.brand{font-size:17px}.bar nav{gap:2px}.bar nav a{padding:8px}.bar nav .btn{padding:8px 14px;font-size:14.5px}
  .stratum{height:56px;padding:0 16px;gap:12px}.stratum span{display:none}
  .s2{width:84%;margin-left:8%}.s3{width:64%;margin-left:18%}
  form.card{grid-template-columns:1fr;padding:20px}
  footer .cols{grid-template-columns:1fr 1fr}footer .cols > div:first-child{grid-column:1/-1}
}
@media (max-width:560px){
  .hero{padding-top:48px}
  .stack{height:350px}.stack .base{left:50px;width:520px}.stack .phone{width:140px;bottom:-30px}
  .stack .c2{display:none}.stack .c1{left:auto;right:0;top:260px;white-space:normal;max-width:240px}
  .grid12{grid-template-columns:1fr}
  .vs{grid-template-columns:1fr}
  .step-v.phones{gap:16px}
}
@media (max-width:420px){.bar nav .btn .long{display:none}}

/* motion: everything is visible without JS; .js turns on the reveals */
.bar{transition:box-shadow .3s,background-color .3s}
.bar .wrap{transition:height .3s}
.bar.scrolled{background:rgba(0,0,0,.86);-webkit-backdrop-filter:saturate(1.4) blur(12px);backdrop-filter:saturate(1.4) blur(12px);box-shadow:0 1px 0 #23282e}
.bar.scrolled .wrap{height:56px}
.bar nav a.on{color:#fff;background:rgba(255,255,255,.08)}
.progress{position:absolute;left:0;bottom:-2px;height:2px;width:100%;background:var(--blue);transform-origin:0 50%;transform:scaleX(0)}
.grid12 > div{position:relative;transition:background-color .25s}
.grid12 > div::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .3s;background:radial-gradient(260px circle at var(--mx,50%) var(--my,50%),rgba(0,153,215,.16),transparent 70%)}
.grid12 > div:hover::before{opacity:1}
.grid12 svg{transition:transform .3s cubic-bezier(.2,.7,.2,1)}
.grid12 > div:hover svg{transform:translateY(-3px) scale(1.08)}
.pains li,.vs,.plan .btn,.who-grid > div{transition:transform .3s cubic-bezier(.2,.7,.2,1),box-shadow .3s}
.pains li:hover{transform:translateY(-4px);box-shadow:0 18px 40px -18px rgba(16,24,40,.35)}
.btn{transition:background-color .2s,color .2s,box-shadow .2s,transform .2s}
.btn:active{transform:scale(.97)}
.stack .base,.stack .phone{transition:transform .5s cubic-bezier(.2,.7,.2,1)}
.faq details::details-content{block-size:0;overflow:hidden;transition:block-size .35s cubic-bezier(.2,.7,.2,1),content-visibility .35s allow-discrete}
.faq details[open]::details-content{block-size:auto}
.faq{interpolate-size:allow-keywords}
@media (prefers-reduced-motion:no-preference){
  .js .rv{opacity:0;transform:translateY(28px);transition:opacity .8s cubic-bezier(.2,.7,.2,1),transform .8s cubic-bezier(.2,.7,.2,1);transition-delay:var(--d,0s)}
  .js .rv.zoom{transform:translateY(40px) scale(.96)}
  .js .rv.in{opacity:1;transform:none}
  .js .hero h1 .w{display:inline-block;opacity:0;transform:translateY(.4em);animation:word .9s cubic-bezier(.2,.7,.2,1) forwards;animation-delay:calc(var(--i) * 70ms + .1s)}
  .js .strata .stratum{transform:scaleX(.6);opacity:0;transform-origin:center;animation:bar .9s cubic-bezier(.2,.7,.2,1) forwards}
  .js .strata .s1{animation-delay:.5s}.js .strata .s2{animation-delay:.62s}.js .strata .s3{animation-delay:.74s}
}
@keyframes word{to{opacity:1;transform:none}}
@keyframes bar{to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.faq details::details-content{transition:none}}
</style></head>
<body>
<header class="bar"><span class="progress" aria-hidden="true"></span><div class="wrap">
  <a class="brand" href="/">${LOGO()}Groundwork</a>
  <nav><a class="hide-sm" href="#how">How it works</a><a class="hide-sm" href="#features">Features</a><a class="hide-sm" href="#pricing">Pricing</a><a href="/login">Sign in</a><a class="btn blue" href="#request">Request<span class="long">&nbsp;a demo</span></a></nav>
</div></header>

<main>
<section class="hero"><div class="wrap">
  <div class="top">
    <div>
      <p class="tag"><span class="tdot" aria-hidden="true"></span>The all-in-one system for real estate</p>
      <h1 class="disp">Every deal, from first call to closed file.</h1>
      <p class="lede">Your CRM, transaction files and e-signing in one system, built for agents, teams and brokerages — instead of paying for four tools and stitching them together.</p>
      <div class="ctas">${billing ? '<a class="btn blue" href="#pricing">Start your free trial</a>' : '<a class="btn blue" href="#request" data-kind="signup">Start your free trial</a>'}<a class="btn ghost-w" href="#request" data-kind="demo">Request a demo</a></div>
      <p class="fine">Free for 14 days, then from $59/month. Cancel anytime.</p>
    </div>
    <div class="stack" aria-hidden="true">
      <div class="base"><img src="/assets/home/crm.jpg" alt="" width="2040" height="1230"></div>
      <div class="phone"><img src="/assets/home/phone-book.jpg" alt="" width="780" height="1560"></div>
      <div class="card c2"><span class="dot" style="background:var(--blue)">+</span><div><b>New lead from your bio page</b><span>Morgan Reyes wants to sell</span></div></div>
      <div class="card c1"><span class="dot" style="background:#1e7a50">✓</span><div><b>Purchase contract signed</b><span>2 of 2 signers, filed to the transaction</span></div></div>
    </div>
  </div>
  <div class="strata" aria-label="What’s inside">
    <a class="stratum s1" href="#how"><b>CRM</b><span>Leads, smart lists, email, booking</span></a>
    <a class="stratum s2" href="#how"><b>Transactions</b><span>Checklists, broker review, key dates</span></a>
    <a class="stratum s3" href="#how"><b>Signings</b><span>E-signatures built in</span></a>
  </div>
</div></section>

<div class="marquee" aria-hidden="true"><div class="track">${Array(2).fill(['14-day free trial', 'Smart lists', 'Lead pages', 'QR codes', 'Booking links', 'Email from Outlook & Gmail', 'Action plans', 'Transaction checklists', 'Broker review', 'E-signing', 'Webhooks', 'Teams & permissions']).flat().map((t) => `<span>${t}</span>`).join('')}</div></div>

<section class="pain"><div class="wrap">
  <div><h2 class="disp sec">Sound familiar?</h2><p class="lead-in">Most agents run their business across a CRM, a transaction system, an e-sign account and a booking app — and pay for every one.</p></div>
  <ul class="pains">
    <li><b><s>Four logins, four bills</s></b><p>One login and one bill for leads, transaction files and signatures.</p></li>
    <li><b><s>Leads going cold</s></b><p>A call list every morning that only shows who’s due today.</p></li>
    <li><b><s>Chasing your broker for approvals</s></b><p>Documents go into a review queue, or out by email to a broker who isn’t on Groundwork.</p></li>
    <li><b><s>Re-typing the same deal everywhere</s></b><p>The deal, the file and the signing share one set of names, dates and prices.</p></li>
  </ul>
</div></section>

<section class="who"><div class="wrap">
  <h2 class="disp sec">Built for how you work.</h2>
  <div class="who-grid">
    <div><h3>Solo agents</h3><p>Run your whole business from one tab.</p><ul><li>Your own lead page and booking link</li><li>A daily call list</li><li>Sign and file without another subscription</li></ul></div>
    <div><h3>Teams</h3><p>Route leads and see who’s following up.</p><ul><li>Lead routing by source and side</li><li>Team leads review their team’s files</li><li>Shared templates and action plans</li></ul></div>
    <div><h3>Brokerages</h3><p>Compliance without the chasing.</p><ul><li>A review queue with the 10-day clock</li><li>Files kept for Arizona’s 5-year rule</li><li>Review documents from brokers outside Groundwork</li></ul></div>
  </div>
</div></section>

<section class="how" id="how"><div class="wrap">
  <h2 class="disp sec">How it works.</h2>
  <p class="lead-in">From the first inquiry to the signed file, in five steps.</p>
  <div class="steps">${STEPS.map(stepHtml).join('')}</div>
</div></section>

<section class="feat" id="features"><div class="wrap">
  <h2 class="disp sec">Everything’s included.</h2>
  <p class="lead-in">Every plan gets all of it. The only add-on will be the full commercial CRM, coming soon.</p>
  <div class="grid12">${FEATURES.map(([k, t, d]) => `<div>${icon(k)}<h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
</div></section>

<section class="next" id="next"><div class="wrap">
  <h2 class="disp sec">What’s coming next.</h2>
  <p class="lead-in">Groundwork keeps growing. Here’s what we’re building now.</p>
  <ol class="road">
    <li><div class="card"><span class="soon">Coming soon</span><h3>A full commercial CRM</h3><p>A fully built-out commercial side, with access to both residential and commercial from one login. An optional add-on from $${COMMERCIAL.price.solo}/month.</p></div></li>
    <li><div class="card"><span class="soon">Coming soon</span><h3>An open API for everything</h3><p>Connect your other tools to your leads, deals, transactions and signings — not just new leads.</p></div></li>
    <li><div class="card"><span class="soon">Coming soon</span><h3>Automatic filing to SkySlope and more</h3><p>Documents you file in Groundwork go straight into SkySlope and the other transaction management systems brokerages use.</p></div></li>
  </ol>
  <p class="fineprint">Planned features can change. Connections to other companies’ software depend on their approval.</p>
</div></section>

<section class="cost"><div class="wrap">
  <div><h2 class="disp sec">Pay for one, not four.</h2><p class="lead-in">What a solo agent typically pays to put the same pieces together, next to Groundwork.</p></div>
  <div>
    <div class="vs">
      <div class="them"><h3>Separate tools</h3><ul><li><span>CRM (Follow Up Boss Grow)</span><span>$58–69</span></li><li><span>Transactions (dotloop)</span><span>$32</span></li><li><span>E-signing (DocuSign Real Estate)</span><span>$25–45</span></li><li><span>Booking &amp; link-in-bio apps</span><span>Extra</span></li></ul><div class="total"><span>Per month</span><b>$115+</b></div></div>
      <div class="us"><h3>Groundwork Solo</h3><ul><li><span>CRM &amp; smart lists</span><span>Included</span></li><li><span>Transactions &amp; broker review</span><span>Included</span></li><li><span>E-signing</span><span>Included</span></li><li><span>Lead pages &amp; booking links</span><span>Included</span></li></ul><div class="total"><span>Per month</span><b>$59</b></div></div>
    </div>
    <p class="fineprint">Other tools’ figures are their published list prices for a single agent as of November 2026 and can change.</p>
  </div>
</div></section>

<section class="pricing" id="pricing"><div class="wrap">
  <h2 class="disp sec">One price for all three.</h2>
  <p class="intro">The residential CRM, transactions and signings come in every plan. Pick the plan that fits how many people log in.</p>
  <p class="trial-note"><b>Every plan starts with a 14-day free trial.</b> Use everything with your own leads and deals before you pay a cent.</p>
  <div class="plans">
  ${PLANS.map(planCol).join('\n  ')}
  </div>
  <div class="addon"><div><span class="soon">Coming soon</span><h3>Commercial add-on</h3><p>The full commercial CRM, with residential and commercial in one login.</p></div>
    <ul>${PLANS.map((p) => `<li><span>${p.name}</span><b>+$${COMMERCIAL.price[p.id]}<small>/month</small></b></li>`).join('')}</ul></div>
  <p class="included-h">Every plan includes</p>
  <ul class="included">
    <li>Lead CRM with smart lists, tasks and action plans</li>
    <li>Email from your own Outlook or Gmail, with opens and clicks</li>
    <li>Lead pages, QR codes and booking links</li>
    <li>Transaction checklists with broker review</li>
    <li>E-signing with signing order and identity checks</li>
    <li>Your own private workspace and team permissions</li>
  </ul>
</div></section>

<section class="walls"><div class="wrap">
  <div><h2 class="disp">Your data stays yours.</h2>
  <p>Every company on Groundwork gets its own private workspace: its own logins, leads, files, email connections and signing links. Nobody outside your company can see your data.</p>
  <p>Inside it, you decide who sees what, team by team.</p></div>
  <div class="lots" aria-hidden="true"><div class="lot you">Your company</div><div class="lot"></div><div class="lot"></div><div class="lot"></div><div class="lot"></div></div>
</div></section>

<section class="founder"><div class="wrap">
  <div class="mono"><img src="/assets/home/austin.jpg" alt="Austin Tatka" width="400" height="400" loading="lazy"></div>
  <div><blockquote>“I was paying for four tools to run one business and still chasing paperwork. Groundwork is the system I wanted as a new agent, as a trainer teaching agents their CRM, and now as a broker.”</blockquote>
  <p class="by"><b>Austin Tatka</b>, founder. 10+ years in Arizona real estate, and a top producer in a 50-agent office his first year.</p></div>
</div></section>

<section class="faq"><div class="wrap">
  <h2 class="disp sec">Questions.</h2>
  <div>${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>
</div></section>

<section class="req" id="request"><div class="wrap">
  <div class="side"><h2 class="disp">See it with your own deals.</h2>
  <p>Tell us a little about your business. We’ll set up a walkthrough, or get your company’s account ready — every plan starts with a 14-day free trial.</p></div>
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

<footer><div class="wrap">
  <div class="cols">
    <div><a class="brand" href="/">${LOGO(22)}Groundwork</a><p style="margin:12px 0 0;max-width:28em">CRM, transactions and e-signing for real estate agents, teams and brokerages.</p></div>
    <div><h4>Product</h4><a href="#how">How it works</a><a href="#features">Features</a><a href="#pricing">Pricing</a></div>
    <div><h4>Get started</h4><a href="#request" data-kind="demo">Request a demo</a><a href="#request" data-kind="signup">Get an account</a><a href="/login">Sign in</a></div>
  </div>
  <div class="legal">© ${new Date().getFullYear()} Groundwork · <a href="/terms" style="display:inline;color:inherit">Terms</a> · <a href="/privacy" style="display:inline;color:inherit">Privacy</a></div>
</div></footer>

${billing ? `<dialog class="su" id="signup" aria-labelledby="su-title">
  <form id="su-form" novalidate>
    <div class="su-head"><h2 id="su-title">Start your free trial</h2><button type="button" class="x" id="su-close" aria-label="Close">×</button></div>
    <p class="sub">14 days free. You won’t be charged until the trial ends, and you can cancel anytime.</p>
    <fieldset style="border:0;padding:0;margin:0"><legend class="sr" style="position:absolute;left:-9999px">Plan</legend>
      <div class="su-plans">${PLANS.map((p) => `<label><input type="radio" name="plan" value="${p.id}"${p.id === 'team' ? ' checked' : ''}><b>${p.name}</b><span>$${p.price}/mo · ${p.users === 1 ? '1 user' : 'up to ' + p.users}</span></label>`).join('')}</div>
    </fieldset>
    <div class="two"><div class="f"><label for="su-name">Your name</label><input id="su-name" name="name" autocomplete="name" required></div>
    <div class="f"><label for="su-email">Email</label><input id="su-email" name="email" type="email" autocomplete="email" required></div></div>
    <div class="two"><div class="f"><label for="su-company">Company or team name</label><input id="su-company" name="company" autocomplete="organization" required></div>
    <div class="f"><label for="su-phone">Phone <span style="font-weight:400;color:var(--muted)">(optional)</span></label><input id="su-phone" name="phone" type="tel" autocomplete="tel"></div></div>
    <div class="hp" aria-hidden="true"><label for="su-site">Leave this empty</label><input id="su-site" name="company_site" tabindex="-1" autocomplete="off"></div>
    <label class="agree"><input type="checkbox" name="agree" id="su-agree"> <span>I agree to the <a href="/terms" target="_blank">Terms of Service</a> and <a href="/privacy" target="_blank">Privacy Policy</a>.</span></label>
    <div class="msg err" id="su-err" role="alert" hidden></div>
    <button class="btn blue go" type="submit" id="su-go">Continue to secure checkout</button>
    <p class="note">You’ll enter your card on Stripe’s secure page. Already have an account? <a href="/login">Sign in</a></p>
  </form>
</dialog>` : ''}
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
<script>
(function(){
  var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Split the headline into words so they rise in one after another.
  var h1=document.querySelector('.hero h1');
  if(h1&&!reduce){var i=0;h1.innerHTML=h1.textContent.split(' ').map(function(w){return '<span class="w" style="--i:'+(i++)+'">'+w+'</span>';}).join(' ');}
  // Sticky bar: solid on scroll, reading progress, current section in the nav.
  var bar=document.querySelector('.bar'),prog=document.querySelector('.progress'),ticking=false;
  function onScroll(){var y=scrollY,h=document.documentElement.scrollHeight-innerHeight;bar.classList.toggle('scrolled',y>10);prog.style.transform='scaleX('+(h>0?y/h:0)+')';ticking=false;}
  addEventListener('scroll',function(){if(!ticking){ticking=true;requestAnimationFrame(onScroll);}},{passive:true});onScroll();
  var links={};document.querySelectorAll('.bar nav a[href^="#"]').forEach(function(a){links[a.getAttribute('href').slice(1)]=a;});
  var navObs;
  if('IntersectionObserver' in window){
    navObs=new IntersectionObserver(function(es){es.forEach(function(e){var a=links[e.target.id];if(a)a.classList.toggle('on',e.isIntersecting);});},{rootMargin:'-45% 0px -50% 0px'});
    ['how','features','pricing'].forEach(function(id){var el=document.getElementById(id);if(el)navObs.observe(el);});
  }
  if(reduce||!('IntersectionObserver' in window))return;
  // Reveal sections as they scroll in; siblings in a group come in one after another.
  var groups=[['h2.sec,.lead-in,.pricing .intro,.walls h2,.walls p,.req h2,.req .side p,.founder blockquote,.founder .by,.included-h',0],['.pains li',.08],['.who-grid > div',.1],['.step-t',0],['.grid12 > div',.04],['.plan',.1],['.included li',.04],['.faq details',.05],['.lot',.07],['.road li',.12]];
  var obs=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');obs.unobserve(e.target);if(e.target.dataset.count)count(e.target);}});},{rootMargin:'0px 0px -8% 0px',threshold:.08});
  groups.forEach(function(g){var seen=new Map();document.querySelectorAll(g[0]).forEach(function(el){var k=el.parentNode,n=seen.get(k)||0;seen.set(k,n+1);el.classList.add('rv');el.style.setProperty('--d',(n*g[1]).toFixed(2)+'s');obs.observe(el);});});
  document.querySelectorAll('.step-v,.vs,.mono,form.card').forEach(function(el){el.classList.add('rv','zoom');el.style.setProperty('--d','.12s');obs.observe(el);});
  // Count the two monthly totals up when they come into view.
  document.querySelectorAll('.vs .total b').forEach(function(b){var m=b.textContent.match(/\\d+/);if(!m)return;b.dataset.count=m[0];b.dataset.fmt=b.textContent;b.classList.add('rv');obs.observe(b);});
  function count(b){var to=+b.dataset.count,t0=performance.now();(function step(t){var p=Math.min(1,(t-t0)/1100),v=Math.round(to*(1-Math.pow(1-p,3)));b.textContent=b.dataset.fmt.replace(/\\d+/,v);if(p<1)requestAnimationFrame(step);})(t0);}
  // Feature tiles: a soft light follows the pointer.
  document.querySelectorAll('.grid12 > div').forEach(function(el){el.addEventListener('pointermove',function(e){var r=el.getBoundingClientRect();el.style.setProperty('--mx',(e.clientX-r.left)+'px');el.style.setProperty('--my',(e.clientY-r.top)+'px');});});
  // Hero product shot tilts a little with the pointer; step screenshots drift as you scroll.
  var stack=document.querySelector('.stack'),base=stack&&stack.querySelector('.base'),ph=stack&&stack.querySelector('.phone');
  if(stack&&matchMedia('(hover: hover) and (min-width: 981px)').matches){
    document.querySelector('.hero').addEventListener('pointermove',function(e){var x=e.clientX/innerWidth-.5,y=e.clientY/innerHeight-.5;base.style.transform='perspective(1600px) rotateY('+(-9+x*6)+'deg) rotateX('+(3-y*4)+'deg)';ph.style.transform='translate('+(x*-14)+'px,'+(y*-10)+'px)';});
  }
  var drift=[].slice.call(document.querySelectorAll('.step-v .shot, .step-v .phone'));
  if(matchMedia('(min-width: 861px)').matches)addEventListener('scroll',function(){requestAnimationFrame(function(){drift.forEach(function(el,i){var r=el.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return;var c=(r.top+r.height/2-innerHeight/2)/innerHeight;el.style.translate='0 '+(c*(el.classList.contains('phone')?-36:-14)).toFixed(1)+'px';});});},{passive:true});
})();
</script>
<script>
(function(){
  var BILLING=${billing ? 'true' : 'false'};
  var d=document.getElementById('signup');
  if(!BILLING||!d||!d.showModal)return;
  var f=document.getElementById('su-form'),err=document.getElementById('su-err'),go=document.getElementById('su-go');
  function open(plan){if(plan){var r=f.querySelector('input[name=plan][value="'+plan+'"]');if(r)r.checked=true;}err.hidden=true;d.showModal();setTimeout(function(){f.name.focus();},50);}
  // Plan "Get started" buttons and "Start your free trial" open the sign-up window.
  document.querySelectorAll('.plan [data-plan]').forEach(function(a){a.textContent='Start free trial';a.addEventListener('click',function(e){e.preventDefault();e.stopImmediatePropagation();open(a.dataset.plan);},true);});
  document.querySelectorAll('a[href="#pricing"].btn.blue').forEach(function(a){a.addEventListener('click',function(e){e.preventDefault();open('team');});});
  document.getElementById('su-close').onclick=function(){d.close();};
  d.addEventListener('click',function(e){if(e.target===d)d.close();});
  // Coming back from a cancelled checkout: reopen with that plan.
  var q=new URLSearchParams(location.search).get('plan');if(q)open(q);
  f.addEventListener('submit',function(e){
    e.preventDefault();err.hidden=true;
    var data={};new FormData(f).forEach(function(v,k){data[k]=v;});data.agree=document.getElementById('su-agree').checked;
    var bad=!data.name.trim()?['Add your name.',f.name]:!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(data.email.trim())?['Add a valid email.',f.email]:!data.company.trim()?['Add your company or team name.',f.company]:!data.agree?['Check the box to agree to the Terms of Service.',document.getElementById('su-agree')]:null;
    if(bad){err.textContent=bad[0];err.hidden=false;bad[1].focus();return;}
    go.disabled=true;go.textContent='Opening secure checkout…';
    fetch('/api/billing/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
      .then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j};});})
      .then(function(x){
        if(x.ok&&x.j.url){location.href=x.j.url;return;}
        if(x.j.code==='off'){d.close();location.hash='request';return;}
        throw new Error(x.j.error||'That didn’t go through. Try again.');
      })
      .catch(function(e2){err.textContent=e2.message;err.hidden=false;go.disabled=false;go.textContent='Continue to secure checkout';});
  });
})();
</script>
</body></html>`;
}
