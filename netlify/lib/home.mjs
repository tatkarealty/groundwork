// The public home page at groundhq.app for signed-out visitors: what Groundwork is, how it
// works, what it costs, and a form to request a demo or an account (requests land on Platform).
import ICONS from './icons.gen.mjs';
import { LINKS } from './landing.mjs';
import { PLANS, COMMERCIAL, FOUNDER, priceOf, extraOf } from '../../src/plans.js';
// While the founding-member presale is on, every price shown is the founding price.
const F = FOUNDER.active;

const MARKS = { solo: 48, team: 72, brokerage: 96 };
const planCol = (p) => `<div class="plan${p.id === 'team' ? ' pop' : ''}" id="plan-${p.id}">
    ${p.id === 'team' ? '<span class="badge">Built for teams</span>' : ''}
    <span class="mark" style="width:${MARKS[p.id]}px;background:${p.id === 'team' ? 'var(--blue)' : p.id === 'brokerage' ? 'var(--ink)' : '#8a939c'}"></span>
    <h3>${p.name}</h3>
    <p class="price">${F ? `<s class="was">$${p.price}</s>` : ''}<b class="disp">$${priceOf(p, F)}</b><span>/month</span></p>
    ${F ? `<p class="lock">${FOUNDER.name} price, locked in</p>` : ''}
    <p class="seats">${p.users === 1 ? '1 user' : `Up to ${p.users} users`}${p.extra ? `, then $${extraOf(p, F)}/month per additional user` : ''}</p>
    <p class="blurb">${p.blurb}</p>
    <a class="btn ${p.id === 'team' ? 'blue' : 'line'}" href="#start" data-plan="${p.id}">Start free trial</a>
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

export const SITE = 'https://groundhq.app';
const TITLE = 'Groundwork | All-in-one real estate CRM, transactions and e-signing';
const DESC = 'Groundwork is the all-in-one real estate CRM for agents, teams and brokerages: leads, email and texting, smart lists, booking links, transaction files with broker review, and built-in e-signing. 14-day free trial.';
const strip = (h) => h.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ');

// Structured data so Google knows this is a software product with prices, who makes it, and the FAQ.
function jsonLd() {
  const offer = (p) => ({ '@type': 'Offer', name: p.name, price: String(priceOf(p, F)), priceCurrency: 'USD', url: SITE + '/#pricing', category: 'subscription' });
  const data = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', '@id': SITE + '/#org', name: 'Groundwork', url: SITE + '/', logo: SITE + '/assets/home/email-logo.png', email: 'hello@groundhq.app' },
    { '@type': 'WebSite', '@id': SITE + '/#site', name: 'Groundwork', url: SITE + '/', publisher: { '@id': SITE + '/#org' } },
    { '@type': 'SoftwareApplication', name: 'Groundwork', applicationCategory: 'BusinessApplication', applicationSubCategory: 'Real estate CRM', operatingSystem: 'Web browser, iOS, Android',
      description: DESC, url: SITE + '/', image: SITE + '/assets/home/og.jpg', publisher: { '@id': SITE + '/#org' },
      featureList: ['Lead CRM', 'Email and texting', 'Business phone numbers', 'Smart lists', 'Booking links', 'Lead pages', 'Transaction management', 'Broker review', 'E-signatures'],
      offers: PLANS.map(offer) },
    { '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: strip(q), acceptedAnswer: { '@type': 'Answer', text: strip(a) } })) },
  ] };
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function homePage({ billing = false } = {}) {
  return `<!doctype html>
<html lang="en"><head><script>document.documentElement.classList.add('js')</script><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${TITLE}</title>
<meta name="description" content="${DESC}">
<link rel="canonical" href="${SITE}/">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:type" content="website"><meta property="og:site_name" content="Groundwork">
<meta property="og:title" content="${TITLE}"><meta property="og:description" content="${DESC}">
<meta property="og:url" content="${SITE}/"><meta property="og:image" content="${SITE}/assets/home/og.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Groundwork: the all-in-one real estate CRM">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${TITLE}"><meta name="twitter:description" content="${DESC}"><meta name="twitter:image" content="${SITE}/assets/home/og.jpg">
<script type="application/ld+json">${jsonLd()}</script>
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

/* what's next: a slider */
.next{padding:96px 0 20px;overflow:hidden}
.next-head{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;flex-wrap:wrap}
.road-nav{display:flex;gap:10px}
.road-nav button{width:46px;height:46px;border-radius:50%;border:1.5px solid var(--ink);background:transparent;color:var(--ink);display:grid;place-items:center;cursor:pointer;transition:background-color .2s,color .2s,opacity .2s}
.road-nav button:hover:not(:disabled){background:var(--ink);color:#fff}
.road-nav button:disabled{opacity:.3;cursor:default}
.road{list-style:none;margin:40px 0 0;padding:6px 0 18px;display:flex;gap:18px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:smooth;scrollbar-width:none;position:relative;outline:none;cursor:grab;-webkit-overflow-scrolling:touch}
.road::-webkit-scrollbar{display:none}
.road.drag{cursor:grabbing;scroll-snap-type:none;scroll-behavior:auto}
.road:focus-visible{outline:2px solid var(--blue);outline-offset:4px;border-radius:8px}
.road li{flex:0 0 calc((100% - 36px) / 3);scroll-snap-align:start;position:relative;padding-top:40px;user-select:none}
.road li::before{content:"";position:absolute;top:6px;left:0;width:20px;height:20px;border-radius:50%;background:var(--paper);border:3px solid var(--blue);z-index:1}
.road li::after{content:"";position:absolute;top:15px;left:20px;right:-18px;border-top:2px dashed #b9c1ca}
.road li:last-child::after{right:0}
.road .card{background:var(--card);border:1px solid var(--rule);border-radius:14px;padding:22px 22px 24px;height:100%;transition:transform .3s cubic-bezier(.2,.7,.2,1),box-shadow .3s}
.road li:hover .card{transform:translateY(-4px);box-shadow:0 18px 40px -18px rgba(16,24,40,.35)}
.road .ic{width:42px;height:42px;border-radius:12px;background:#e6f5fc;color:var(--blue-ink);display:grid;place-items:center;margin-bottom:14px}
.road .soon{display:inline-block;font-size:12.5px;font-weight:700;color:var(--blue-ink);background:#e6f5fc;border-radius:999px;padding:3px 10px;margin-bottom:10px}
.road .soon.add{background:#f1ecfb;color:#5b3fa8}
.road h3{font-size:19px;margin:0 0 8px;line-height:1.3}
.road p{margin:0;color:var(--muted);font-size:15.5px}
.road-bar{height:4px;border-radius:4px;background:#d3d8dd;margin-top:6px;overflow:hidden}
.road-bar span{display:block;height:100%;width:30%;background:var(--blue);border-radius:4px;transition:transform .2s,width .2s}
.next .fineprint{margin-top:16px}
@media (max-width:980px){.road li{flex-basis:calc((100% - 18px) / 2)}}
@media (max-width:620px){.road li{flex-basis:84%}.road-nav button{width:42px;height:42px}}
@media (prefers-reduced-motion:reduce){.road{scroll-behavior:auto}.road .card{transition:none}}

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
.plan .price .was{color:#8a939c;font-size:22px;font-weight:600;text-decoration-thickness:2px;margin-right:2px}
.plan .lock{margin:6px 0 0;font-size:13px;font-weight:700;color:var(--blue-ink)}
.founder-band{display:flex;gap:16px;align-items:center;background:var(--ink);color:#fff;border-radius:14px;padding:16px 20px;margin:-14px 0 18px}
.founder-band b{color:#fff}
.founder-band div{color:#c9d1d9;font-size:15.5px}
.fb-tag{flex:none;background:var(--blue);color:#fff;font-weight:700;font-size:13px;border-radius:999px;padding:5px 12px;white-space:nowrap}
@media (max-width:620px){.founder-band{flex-direction:column;align-items:flex-start;gap:10px}}
.wp .pr s{color:#8a939c;font-weight:500;font-size:14px}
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

/* sign-up */
.start{padding:96px 0 40px}
.start .wrap{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:56px;align-items:start}
.start-side h2{font-size:clamp(34px,4.4vw,58px);margin:0 0 16px}
.start-side > p{color:var(--muted);font-size:17.5px;max-width:28em;margin:0 0 28px}
.how-steps{list-style:none;margin:0;padding:0;counter-reset:hs;display:grid;gap:4px}
.how-steps li{counter-increment:hs;display:grid;grid-template-columns:40px 1fr;column-gap:14px;padding:10px 0;position:relative}
.how-steps li::before{content:counter(hs);grid-row:span 2;width:34px;height:34px;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;font-weight:700;font-size:15px}
.how-steps li:not(:last-child)::after{content:"";position:absolute;left:16px;top:48px;bottom:-6px;border-left:2px dotted #a9b2bc}
.how-steps b{font-size:17px}
.how-steps span{color:var(--muted);font-size:15px}
.trust{display:flex;gap:10px;align-items:center;margin:26px 0 0;color:var(--muted);font-size:14.5px}
.trust svg{color:var(--good,#1e7a50);flex:none}
.wiz{background:var(--card);border:1px solid var(--rule);border-radius:20px;box-shadow:0 1px 2px rgba(16,24,40,.05),0 40px 80px -40px rgba(16,24,40,.35);overflow:hidden;scroll-margin-top:90px}
.wiz-bar{padding:22px 28px 0}
.wiz-track{height:6px;border-radius:6px;background:#e7eaee;overflow:hidden}
.wiz-track span{display:block;height:100%;width:0;background:var(--blue);border-radius:6px;transition:width .45s cubic-bezier(.2,.7,.2,1)}
.wiz-labels{list-style:none;margin:10px 0 0;padding:0;display:flex;justify-content:space-between;font-size:13.5px;font-weight:600;color:#8a939c}
.wiz-labels li.on{color:var(--ink)}
.wiz-labels li.done{color:#1e7a50}
.wiz-labels li.done::before{content:"";width:9px;height:5px;border-left:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(-45deg) translateY(-2px)}
.wiz form{padding:20px 28px 28px}
.wiz h3{font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:26px;line-height:1.1;margin:6px 0 4px;outline:none}
.wiz .sub{color:var(--muted);margin:0 0 18px;font-size:15.5px}
.wiz-step:not([hidden]){animation:stepin .4s cubic-bezier(.2,.7,.2,1)}
@keyframes stepin{from{opacity:0;transform:translateX(14px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.wiz-step:not([hidden]){animation:none}.wiz-track span{transition:none}}
.wp-list{display:grid;gap:10px}
.wp{display:grid;grid-template-columns:22px 1fr auto;gap:4px 14px;align-items:center;border:1.5px solid #c9d0d7;border-radius:14px;padding:16px 18px;cursor:pointer;transition:border-color .2s,background-color .2s}
.wp:hover{border-color:#8fa0b0}
.wp input{position:absolute;opacity:0;pointer-events:none}
.wp .rad{width:20px;height:20px;border-radius:50%;border:2px solid #9aa4ae;grid-row:span 2;display:grid;place-items:center}
.wp .rad::after{content:"";width:10px;height:10px;border-radius:50%;background:var(--blue);transform:scale(0);transition:transform .2s}
.wp b{font-size:17px}
.wp .pr{text-align:right;font-weight:700;font-size:20px;grid-row:span 2}
.wp .pr small{font-size:13px;color:var(--muted);font-weight:500}
.wp .d{color:var(--muted);font-size:14.5px;grid-column:2}
.wp .pop{font-size:12px;font-weight:700;color:var(--blue-ink);background:#e6f5fc;border-radius:999px;padding:2px 8px;margin-left:8px;vertical-align:2px}
.wp:has(input:checked){border-color:var(--blue);background:#f4fbfe;box-shadow:inset 0 0 0 1px var(--blue)}
.wp:has(input:checked) .rad{border-color:var(--blue)}
.wp:has(input:checked) .rad::after{transform:scale(1)}
.wp:has(input:focus-visible){outline:2px solid var(--blue);outline-offset:2px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px 16px}
.sum{margin:0 0 18px;border:1px solid var(--rule);border-radius:14px;overflow:hidden}
.sum div{display:flex;justify-content:space-between;gap:16px;padding:12px 16px;border-bottom:1px solid var(--rule);font-size:15.5px}
.sum div:last-child{border-bottom:0}
.sum dt{color:var(--muted)}
.sum dd{margin:0;font-weight:600;text-align:right;min-width:0;overflow-wrap:anywhere}
.sum .today{background:#f2faf5}
.sum .today dd{color:#1e7a50;font-size:18px}
.agree{display:flex;gap:10px;align-items:flex-start;font-size:15px;color:var(--muted);cursor:pointer}
.agree input{margin-top:3px;accent-color:var(--blue);width:18px;height:18px;flex:none}
.wiz-nav{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:22px}
.wiz-nav .btn.blue{flex:1;max-width:340px;margin-left:auto;padding:14px 22px;min-width:0;white-space:normal;text-align:center}
.wiz-labels li{white-space:nowrap;line-height:20px;display:flex;align-items:center;gap:4px}
.wiz .note{font-size:13.5px;color:var(--muted);margin:14px 0 0;display:flex;gap:8px;align-items:flex-start}
.wiz .note svg{flex:none;margin-top:3px}
.wiz .msg{margin-top:16px}
.wiz-done{padding:36px 28px 34px;text-align:left}
.wiz-pw{padding:20px 28px 28px}
.wiz-pw .hint{font-size:13px;color:var(--muted);margin:8px 0 0}
.f input[readonly]{background:#f3f5f7;color:var(--muted)}
@media (max-width:560px){.wiz-pw{padding:16px 18px 22px}}
.wiz-done h3{margin-bottom:8px}
.f{display:flex;flex-direction:column;gap:6px;min-width:0}
.f.full{grid-column:1/-1}
.f label{font-size:14px;font-weight:600}
.f input,.f select,.f textarea{font:inherit;font-size:16px;color:var(--ink);background:#fff;border:1px solid #c3cad2;border-radius:8px;padding:12px;width:100%}
.f input:focus,.f select:focus,.f textarea:focus{outline:none;border-color:var(--blue);box-shadow:0 0 0 3px rgba(0,153,215,.18)}
.f input[aria-invalid=true]{border-color:#c4473d}
.f textarea{min-height:90px;resize:vertical}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.msg{border-radius:8px;padding:12px 14px;font-weight:500}
.msg.err{background:#fdecea;color:#a3271f}
.msg a{color:inherit;font-weight:700}

/* demo */
.demo{padding:20px 0 110px}
.demo-card{background:var(--black);color:#fff;border-radius:20px;padding:28px 32px;display:flex;align-items:center;justify-content:space-between;gap:24px;flex-wrap:wrap}
.demo-card h3{font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:26px;margin:0 0 4px}
.demo-card p{margin:0;color:#aab3bd}
#req-form{background:var(--card);border:1px solid var(--rule);border-radius:16px;padding:26px;display:grid;grid-template-columns:1fr 1fr;gap:14px 16px;margin-top:14px}
#req-form[hidden]{display:none}
.formfoot{grid-column:1/-1;display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.formfoot small{color:var(--muted)}
#req-form .msg{grid-column:1/-1}
.done{grid-column:1/-1;padding:12px 4px}
.done h3{font-family:'Archivo',sans-serif;font-stretch:118%;font-size:26px;margin:0 0 8px}
.done p{color:var(--muted);margin:0}
@media (max-width:860px){.start .wrap{grid-template-columns:1fr;gap:32px}.how-steps{grid-template-columns:1fr 1fr;gap:4px 12px}.how-steps li::after{display:none}}
@media (max-width:560px){.wiz-bar{padding:18px 18px 0}.wiz form{padding:16px 18px 22px}.grid2,#req-form{grid-template-columns:1fr}.how-steps{grid-template-columns:1fr}.wp{grid-template-columns:22px 1fr;padding:14px}.wp .pr{grid-row:auto;grid-column:2;text-align:left;font-size:17px}.wiz-nav .btn.blue{max-width:none}.wiz-nav .btn.line{padding:14px 18px}.wiz-labels{font-size:12.5px}.demo-card{padding:24px 20px}}

/* footer */
footer{background:var(--black);color:#9aa4ae;padding:56px 0 34px;font-size:14.5px}
footer .cols{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:32px}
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
  <nav><a class="hide-sm" href="#how">How it works</a><a class="hide-sm" href="#features">Features</a><a class="hide-sm" href="#pricing">Pricing</a><a href="/login">Sign in</a><a class="btn blue" href="#start">Start<span class="long">&nbsp;free trial</span></a></nav>
</div></header>

<main>
<section class="hero"><div class="wrap">
  <div class="top">
    <div>
      <p class="tag"><span class="tdot" aria-hidden="true"></span>The all-in-one system for real estate</p>
      <h1 class="disp">Every deal, from first call to closed file.</h1>
      <p class="lede">Your CRM, transaction files and e-signing in one system, built for agents, teams and brokerages — instead of paying for four tools and stitching them together.</p>
      <div class="ctas"><a class="btn blue" href="#start">Start your free trial</a><a class="btn ghost-w" href="#request">Book a demo</a></div>
      <p class="fine">${F ? `${FOUNDER.name} presale: from <s>$${PLANS[0].price}</s> $${priceOf(PLANS[0], true)}/month, locked in while you stay subscribed. 14 days free.` : `Free for 14 days, then from $${PLANS[0].price}/month. Cancel anytime.`}</p>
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
  <div class="next-head"><div><h2 class="disp sec">What’s coming next.</h2>
  <p class="lead-in">Groundwork keeps growing. Here’s what we’re building now.</p></div>
  <div class="road-nav"><button type="button" id="road-prev" aria-label="Previous" aria-controls="road"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" id="road-next" aria-label="Next" aria-controls="road"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div></div>
  <ol class="road" id="road" tabindex="0" aria-label="Coming soon to Groundwork — scroll sideways for more">
    <li><div class="card"><span class="ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-5h4v5"/></svg></span><span class="soon">Coming soon</span><h3>MLS integration</h3><p>Type an MLS number and the listing fills itself in — address, price, beds, baths, photos and status — on the deal and the transaction.</p></div></li>
    <li><div class="card"><span class="ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21zM10 8h4M10 12h4M10 16h2"/></svg></span><span class="soon">Coming soon</span><h3>Tax records and property data</h3><p>Owner names, parcel number, assessed value, lot size and sale history on every address, without leaving Groundwork.</p></div></li>
    <li><div class="card"><span class="ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h4"/></svg></span><span class="soon">Coming soon</span><h3>Fillable contracts and forms</h3><p>Purchase contracts, addendums and disclosures that fill from the deal, then go straight out for signature and land in the file.</p></div></li>
    <li><div class="card"><span class="ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h6l2 2h10v10H3zM12 12v5M9.5 14.5L12 17l2.5-2.5"/></svg></span><span class="soon">Coming soon</span><h3>Automatic filing to SkySlope and more</h3><p>Documents you file in Groundwork go straight into SkySlope and the other transaction management systems brokerages use.</p></div></li>
    <li><div class="card"><span class="ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 9l-4 3 4 3M16 9l4 3-4 3M13 6l-2 12"/></svg></span><span class="soon">Coming soon</span><h3>An open API for everything</h3><p>Connect your other tools to your leads, deals, transactions and signings — not just new leads.</p></div></li>
    <li><div class="card"><span class="ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V7l8-4 8 4v14M9 21v-6h6v6M8 10h.01M12 10h.01M16 10h.01"/></svg></span><span class="soon add">Add-on · coming soon</span><h3>A full commercial CRM</h3><p>A fully built-out commercial side, with residential and commercial from one login. An optional add-on from $${COMMERCIAL.price.solo}/month.</p></div></li>
  </ol>
  <div class="road-bar" aria-hidden="true"><span id="road-bar"></span></div>
  <p class="fineprint">Planned features can change. MLS data and connections to other companies’ software depend on their approval.</p>
</div></section>

<section class="cost"><div class="wrap">
  <div><h2 class="disp sec">Pay for one, not four.</h2><p class="lead-in">What a solo agent typically pays to put the same pieces together, next to Groundwork.</p></div>
  <div>
    <div class="vs">
      <div class="them"><h3>Separate tools</h3><ul><li><span>CRM (Follow Up Boss Grow)</span><span>$58–69</span></li><li><span>Transactions (dotloop)</span><span>$32</span></li><li><span>E-signing (DocuSign Real Estate)</span><span>$25–45</span></li><li><span>Booking &amp; link-in-bio apps</span><span>Extra</span></li></ul><div class="total"><span>Per month</span><b>$115+</b></div></div>
      <div class="us"><h3>Groundwork Solo</h3><ul><li><span>CRM &amp; smart lists</span><span>Included</span></li><li><span>Transactions &amp; broker review</span><span>Included</span></li><li><span>E-signing</span><span>Included</span></li><li><span>Lead pages &amp; booking links</span><span>Included</span></li></ul><div class="total"><span>Per month</span><b>$${priceOf(PLANS[0], F)}</b></div></div>
    </div>
    <p class="fineprint">Other tools’ figures are their published list prices for a single agent as of November 2026 and can change.</p>
  </div>
</div></section>

<section class="pricing" id="pricing"><div class="wrap">
  <h2 class="disp sec">One price for all three.</h2>
  <p class="intro">The residential CRM, transactions and signings come in every plan. Pick the plan that fits how many people log in.</p>
  ${F ? `<div class="founder-band"><span class="fb-tag">${FOUNDER.name} presale</span><div><b>Save about a third, for as long as you stay subscribed.</b> Sign up during the presale and your price never goes up — even after regular pricing starts. Extra users stay at $${FOUNDER.extra}/month too.</div></div>` : ''}
  <p class="trial-note"><b>Every plan starts with a 14-day free trial.</b> Use everything with your own leads and deals before you pay a cent.</p>
  <div class="plans">
  ${PLANS.map(planCol).join('\n  ')}
  </div>
  <div class="addon"><div><span class="soon">Coming soon</span><h3>Commercial add-on</h3><p>The full commercial CRM, with residential and commercial in one login.</p></div>
    <ul>${PLANS.map((p) => `<li><span>${p.name}</span><b>+$${COMMERCIAL.price[p.id]}<small>/month</small></b></li>`).join('')}</ul></div>
  <p class="included-h">Every plan includes</p>
  <ul class="included">
    <li>Lead CRM with smart lists, tasks and action plans</li>
    <li>Email from your own Outlook or Gmail, with open tracking</li>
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

<section class="start" id="start"><div class="wrap">
  <div class="start-side">
    <h2 class="disp">Start your free trial.</h2>
    <p>Set up your company in about two minutes. Nothing is charged for 14 days, and you can cancel anytime.</p>
    <ol class="how-steps">
      <li><b>Pick a plan</b><span>You can switch later.</span></li>
      <li><b>Tell us about you</b><span>Name, email and company.</span></li>
      ${billing ? '<li><b>Add a card</b><span>On Stripe’s secure page. $0 today.</span></li>' : ''}
      <li><b>Pick your password</b><span>You’re signed in and ready to go.</span></li>
    </ol>
    <p class="trust"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>${billing ? 'Payments are handled by Stripe. Card numbers never touch Groundwork.' : 'No card needed to start. Your data stays private to your company.'}</p>
  </div>
  <div class="wiz" id="wiz">
    <div class="wiz-bar"><div class="wiz-track" aria-hidden="true"><span id="wiz-fill"></span></div>
      <ol class="wiz-labels" aria-label="Sign-up steps"><li class="on">Plan</li><li>Your details</li><li>Review</li></ol></div>
    <form id="wiz-form" novalidate>
      <section class="wiz-step" data-step="1" aria-labelledby="ws1">
        <h3 id="ws1" tabindex="-1">Pick your plan</h3><p class="sub">Every plan includes the CRM, transactions and e-signing.</p>
        <div class="wp-list" role="radiogroup" aria-labelledby="ws1">${PLANS.map((p) => `<label class="wp"><input type="radio" name="plan" value="${p.id}"${p.id === 'team' ? ' checked' : ''}><span class="rad"></span><b>${p.name}${p.id === 'team' ? '<span class="pop">Built for teams</span>' : ''}</b><span class="pr">${F ? `<s>$${p.price}</s> ` : ''}$${priceOf(p, F)}<small>/mo</small></span><span class="d">${p.users === 1 ? '1 user' : `Up to ${p.users} users, then $${extraOf(p, F)}/mo each`}${F ? ' · locked in' : ''}</span></label>`).join('')}</div>
        <div class="wiz-nav"><span></span><button class="btn blue" type="submit">Continue</button></div>
      </section>
      <section class="wiz-step" data-step="2" aria-labelledby="ws2" hidden>
        <h3 id="ws2" tabindex="-1">Tell us about you</h3><p class="sub">You’ll sign in with this email.</p>
        <div class="grid2">
          <div class="f"><label for="w-name">Your name</label><input id="w-name" name="name" autocomplete="name" required></div>
          <div class="f"><label for="w-email">Work email</label><input id="w-email" name="email" type="email" autocomplete="email" required></div>
          <div class="f"><label for="w-company">Company or team name</label><input id="w-company" name="company" autocomplete="organization" required></div>
          <div class="f"><label for="w-phone">Phone <span style="font-weight:400;color:var(--muted)">(optional)</span></label><input id="w-phone" name="phone" type="tel" autocomplete="tel"></div>
        </div>
        <div class="hp" aria-hidden="true"><label for="w-site">Leave this empty</label><input id="w-site" name="company_site" tabindex="-1" autocomplete="off"></div>
        <div class="wiz-nav"><button class="btn line" type="button" data-back>Back</button><button class="btn blue" type="submit">Continue</button></div>
      </section>
      <section class="wiz-step" data-step="3" aria-labelledby="ws3" hidden>
        <h3 id="ws3" tabindex="-1">Review and start</h3><p class="sub">Check everything looks right.</p>
        <dl class="sum">
          <div><dt>Plan</dt><dd id="s-plan"></dd></div>
          <div><dt>Company</dt><dd id="s-company"></dd></div>
          <div><dt>Sign-in email</dt><dd id="s-email"></dd></div>
          <div class="today"><dt>Due today</dt><dd>$0.00</dd></div>
          <div><dt>After your trial</dt><dd id="s-then"></dd></div>
        </dl>
        <label class="agree"><input type="checkbox" name="agree" id="w-agree"><span>I agree to the <a href="/terms" target="_blank">Terms of Service</a> and <a href="/privacy" target="_blank">Privacy Policy</a>.</span></label>
        <div class="wiz-nav"><button class="btn line" type="button" data-back>Back</button><button class="btn blue" type="submit" id="wiz-go">${billing ? 'Continue to secure payment' : 'Start my free trial'}</button></div>
        <p class="note"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><span id="wiz-note">${billing ? 'Next you’ll add a card on Stripe’s secure page, then come right back here to pick your password.' : 'No card needed today. You’ll pick your password next and go straight in.'}</span></p>
      </section>
      <div class="msg err" id="wiz-err" role="alert" hidden></div>
    </form>
  </div>
</div></section>

<section class="demo" id="request"><div class="wrap">
  <div class="demo-card"><div><h3>Rather see it first?</h3><p>Book a walkthrough and we’ll show you Groundwork with deals like yours.</p></div>
    <button class="btn blue" type="button" id="demo-open" aria-expanded="false" aria-controls="req-form">Book a demo</button></div>
  <form id="req-form" novalidate hidden>
    <input type="hidden" name="kind" value="demo">
    <div class="f"><label for="r-name">Your name</label><input id="r-name" name="name" autocomplete="name" required></div>
    <div class="f"><label for="r-email">Email</label><input id="r-email" name="email" type="email" autocomplete="email" required></div>
    <div class="f"><label for="r-phone">Phone</label><input id="r-phone" name="phone" type="tel" autocomplete="tel"></div>
    <div class="f"><label for="r-company">Company or team name</label><input id="r-company" name="company" autocomplete="organization"></div>
    <div class="f"><label for="r-who">I’m a</label><select id="r-who" name="who"><option>Solo agent</option><option>Team</option><option selected>Brokerage</option><option>Other</option></select></div>
    <div class="f"><label for="r-size">How many agents?</label><select id="r-size" name="size"><option value="1">Just me</option><option value="2-5">2–5</option><option value="6-20">6–20</option><option value="21-50">21–50</option><option value="50+">More than 50</option></select></div>
    <div class="f full"><label for="r-msg">Anything we should know? <span style="font-weight:400;color:var(--muted)">(optional)</span></label><textarea id="r-msg" name="message" placeholder="What you use today, what you want to move off of, timing…"></textarea></div>
    <div class="hp" aria-hidden="true"><label for="r-site">Leave this empty</label><input id="r-site" name="company_site" tabindex="-1" autocomplete="off"></div>
    <div class="msg err" id="req-err" role="alert" hidden></div>
    <div class="formfoot"><button class="btn blue" type="submit" id="req-send">Request a demo</button><small>We’ll reply by email, usually within one business day.</small></div>
  </form>
</div></section>
</main>

<footer><div class="wrap">
  <div class="cols">
    <div><a class="brand" href="/">${LOGO(22)}Groundwork</a><p style="margin:12px 0 0;max-width:28em">CRM, transactions and e-signing for real estate agents, teams and brokerages.</p></div>
    <div><h4>Product</h4><a href="#how">How it works</a><a href="#features">Features</a><a href="#pricing">Pricing</a></div>
    <div><h4>Compare</h4>${LINKS.map(([p, t]) => `<a href="${p}">${t}</a>`).join('')}</div>
    <div><h4>Get started</h4><a href="#start">Start free trial</a><a href="#request">Book a demo</a><a href="/login">Sign in</a></div>
  </div>
  <div class="legal">© ${new Date().getFullYear()} Groundwork · <a href="/terms" style="display:inline;color:inherit">Terms</a> · <a href="/privacy" style="display:inline;color:inherit">Privacy</a></div>
</div></footer>

<script>
(function(){
  var BILLING=${billing ? 'true' : 'false'};
  var PLANS=${JSON.stringify(PLANS.map((p) => ({ id: p.id, name: p.name, price: priceOf(p, F), users: p.users, extra: extraOf(p, F) })))}, FOUNDER=${F ? 'true' : 'false'};
  var EMAIL=/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
  var f=document.getElementById('wiz-form'),wiz=document.getElementById('wiz'),err=document.getElementById('wiz-err'),fill=document.getElementById('wiz-fill');
  var steps=[].slice.call(f.querySelectorAll('.wiz-step')),labels=[].slice.call(document.querySelectorAll('.wiz-labels li')),cur=1;
  var KEY='gw:signup';
  function plan(){var r=f.querySelector('input[name=plan]:checked'),id=r?r.value:'team';for(var i=0;i<PLANS.length;i++)if(PLANS[i].id===id)return PLANS[i];return PLANS[1];}
  function val(n){return (f[n].value||'').trim();}
  function save(){try{sessionStorage.setItem(KEY,JSON.stringify({plan:plan().id,name:val('name'),email:val('email'),company:val('company'),phone:val('phone')}));}catch(e){}}
  function restore(){try{var d=JSON.parse(sessionStorage.getItem(KEY)||'null');if(!d)return;['name','email','company','phone'].forEach(function(k){if(d[k])f[k].value=d[k];});pick(d.plan);}catch(e){}}
  function pick(id){var r=f.querySelector('input[name=plan][value="'+id+'"]');if(r)r.checked=true;}
  function fail(msg,el){err.innerHTML=msg;err.hidden=false;if(el){el.setAttribute('aria-invalid','true');el.focus();}}
  function go(n,focus){
    cur=n;err.hidden=true;
    steps.forEach(function(s){s.hidden=+s.dataset.step!==n;});
    labels.forEach(function(l,i){l.className=i+1<n?'done':i+1===n?'on':'';if(i+1===n)l.setAttribute('aria-current','step');else l.removeAttribute('aria-current');});
    fill.style.width=((n-1)/2*100)+'%';
    if(n===3)summary();
    if(focus!==false){var h=steps[n-1].querySelector('h3');if(n===2&&!val('name'))f.name.focus();else h.focus({preventScroll:true});}
    save();
  }
  function summary(){
    var p=plan(),d=new Date(Date.now()+14*864e5);
    document.getElementById('s-plan').textContent=p.name+' · $'+p.price+'/month'+(FOUNDER?' (founding member, locked in)':'');
    document.getElementById('s-company').textContent=val('company');
    document.getElementById('s-email').textContent=val('email');
    document.getElementById('s-then').textContent='$'+p.price+'/month starting '+d.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'});
  }
  f.addEventListener('input',function(e){if(e.target.removeAttribute)e.target.removeAttribute('aria-invalid');});
  [].forEach.call(f.querySelectorAll('[data-back]'),function(b){b.addEventListener('click',function(){go(cur-1);});});
  // Every "Start free trial" button lands here; plan buttons pick their plan and skip to step 2.
  [].forEach.call(document.querySelectorAll('a[href="#start"]'),function(a){a.addEventListener('click',function(e){
    e.preventDefault();
    if(a.dataset.plan){pick(a.dataset.plan);if(cur===1)go(2,false);}
    wiz.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    setTimeout(function(){var h=steps[cur-1].querySelector(cur===2&&!val('name')?'input':'h3');h.focus({preventScroll:true});},450);
    try{history.replaceState(null,'','#start');}catch(x){}
  });});
  f.addEventListener('submit',function(e){
    e.preventDefault();err.hidden=true;
    if(cur===1)return go(2);
    if(cur===2){
      if(!val('name'))return fail('Add your name.',f.name);
      if(!EMAIL.test(val('email')))return fail('Add a valid email. You’ll sign in with it.',f.email);
      if(!val('company'))return fail('Add your company or team name.',f.company);
      return go(3);
    }
    var agree=document.getElementById('w-agree');
    if(!agree.checked)return fail('Check the box to agree to the Terms of Service.',agree);
    var btn=document.getElementById('wiz-go'),label=btn.textContent,p=plan();
    btn.disabled=true;btn.textContent=BILLING?'Opening secure payment…':'Starting…';
    var data={plan:p.id,name:val('name'),email:val('email'),company:val('company'),phone:val('phone'),company_site:f.company_site.value,agree:true};
    var done=function(x){btn.disabled=false;btn.textContent=label;fail(x);};
    if(BILLING){
      fetch('/api/billing/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
        .then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j};});})
        .then(function(x){
          if(x.ok&&x.j.url){location.href=x.j.url;return;}
          if(x.j.code==='exists')return done('That email already has a Groundwork login. <a href="/login">Sign in</a> instead, or go back and use a different email.');
          if(x.j.code==='off')return trial(data,done);
          done(x.j.error||'That didn’t go through. Try again.');
        })
        .catch(function(){done('We couldn’t reach the server. Check your connection and try again.');});
    } else trial(data,done);
  });
  // No card step yet (Stripe not connected): the account is made right away, then they pick a password here.
  function trial(data,done){
    fetch('/api/billing/trial',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
      .then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j};});})
      .then(function(x){
        if(x.j.code==='card')return location.reload();
        if(x.j.code==='exists')return done('That email already has a Groundwork login. <a href="/login">Sign in</a> instead, or go back and use a different email.');
        if(!x.ok)return done(x.j.error||'That didn’t go through. Try again.');
        try{sessionStorage.removeItem(KEY);}catch(e){}
        password(x.j);
      })
      .catch(function(){done('We couldn’t reach the server. Check your connection and try again.');});
  }
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function password(d){
    labels.forEach(function(l){l.className='done';l.removeAttribute('aria-current');});fill.style.width='100%';
    var first=(d.name||'').split(' ')[0];
    f.outerHTML='<form class="wiz-pw" method="post" action="/api/auth/setup" id="wiz-pw" novalidate>'+
      '<h3 tabindex="-1" id="pw-h">'+(first?'You’re in, '+esc(first)+'.':'You’re in.')+'</h3><p class="sub">'+esc(d.company)+' is ready. Pick a password to finish — you’ll go straight in.</p>'+
      '<input type="hidden" name="t" value="'+esc(d.token)+'">'+
      '<div class="grid2"><div class="f full"><label for="pw-email">Sign-in email</label><input id="pw-email" name="username" value="'+esc(d.email)+'" autocomplete="username" readonly></div>'+
      '<div class="f"><label for="pw-next">Password</label><input id="pw-next" name="next" type="password" autocomplete="new-password" minlength="10" required></div>'+
      '<div class="f"><label for="pw-confirm">Confirm password</label><input id="pw-confirm" name="confirm" type="password" autocomplete="new-password" minlength="10" required></div></div>'+
      '<p class="hint">At least 10 characters. A short phrase works well.</p>'+
      '<div class="msg err" id="pw-err" role="alert" hidden></div>'+
      '<div class="wiz-nav"><span></span><button class="btn blue" type="submit" id="pw-go">Finish and sign in</button></div>'+
      '<p class="note">We’ve also emailed '+esc(d.email)+' your sign-in details.</p></form>';
    var pf=document.getElementById('wiz-pw'),pe=document.getElementById('pw-err');
    pf.addEventListener('submit',function(e){
      var a=pf.next.value,b=pf.confirm.value,m=a.length<10?'Your password needs at least 10 characters.':a!==b?'The two passwords don’t match.':'';
      if(m){e.preventDefault();pe.textContent=m;pe.hidden=false;(a.length<10?pf.next:pf.confirm).focus();return;}
      var g=document.getElementById('pw-go');g.disabled=true;g.textContent='Signing you in…';
    });
    document.getElementById('pw-next').focus();
  }
  restore();
  // Back from a cancelled checkout: pick up on the review step.
  var q=new URLSearchParams(location.search).get('plan');
  if(q){pick(q);if(val('name')&&val('email')&&val('company'))go(3,false);else go(2,false);setTimeout(function(){wiz.scrollIntoView({block:'start'});},50);}
})();
(function(){
  var f=document.getElementById('req-form'),open=document.getElementById('demo-open'),err=document.getElementById('req-err'),btn=document.getElementById('req-send');
  function show(){if(!f.hidden)return;f.hidden=false;open.setAttribute('aria-expanded','true');open.textContent='Tell us about you';open.disabled=true;}
  open.addEventListener('click',function(){show();f.name.focus();});
  [].forEach.call(document.querySelectorAll('a[href="#request"]'),function(a){a.addEventListener('click',function(){show();setTimeout(function(){f.name.focus({preventScroll:true});},400);});});
  if(location.hash==='#request')show();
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
        f.innerHTML='<div class="done" id="req-done" tabindex="-1"><h3>Demo requested.</h3><p>Thanks, '+d.name.trim().split(' ')[0].replace(/[<>&"]/g,'')+'. We’ll email '+d.email.trim().replace(/[<>&"]/g,'')+' to set up a time.</p></div>';
        document.getElementById('req-done').focus();
      })
      .catch(function(e2){err.textContent=e2.message;err.hidden=false;btn.disabled=false;btn.textContent='Request a demo';});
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

  // "What's coming next" slider: arrows, drag with the mouse, progress bar.
  var road=document.getElementById('road'),prev=document.getElementById('road-prev'),next=document.getElementById('road-next'),rbar=document.getElementById('road-bar');
  if(road){
    var step=function(){var li=road.querySelector('li');return li?li.getBoundingClientRect().width+18:300;};
    var sync=function(){var max=road.scrollWidth-road.clientWidth;prev.disabled=road.scrollLeft<=4;next.disabled=road.scrollLeft>=max-4;rbar.style.width=(road.clientWidth/road.scrollWidth*100)+'%';rbar.style.transform='translateX('+(max>0?road.scrollLeft/max*(road.scrollWidth/road.clientWidth-1)*100:0)+'%)';};
    prev.onclick=function(){road.scrollBy({left:-step(),behavior:reduce?'auto':'smooth'});};
    next.onclick=function(){road.scrollBy({left:step(),behavior:reduce?'auto':'smooth'});};
    road.addEventListener('scroll',function(){requestAnimationFrame(sync);},{passive:true});addEventListener('resize',sync);sync();
    road.addEventListener('keydown',function(e){if(e.key==='ArrowRight'){e.preventDefault();next.onclick();}if(e.key==='ArrowLeft'){e.preventDefault();prev.onclick();}});
    var down=null,moved=false;
    road.addEventListener('pointerdown',function(e){if(e.pointerType!=='mouse')return;down={x:e.clientX,l:road.scrollLeft};moved=false;road.classList.add('drag');});
    addEventListener('pointermove',function(e){if(!down)return;var dx=e.clientX-down.x;if(Math.abs(dx)>3)moved=true;road.scrollLeft=down.l-dx;});
    addEventListener('pointerup',function(){if(!down)return;down=null;road.classList.remove('drag');var i=Math.round(road.scrollLeft/step());road.scrollTo({left:i*step(),behavior:reduce?'auto':'smooth'});});
    road.addEventListener('click',function(e){if(moved){e.preventDefault();e.stopPropagation();moved=false;}},true);
  }
  if(reduce||!('IntersectionObserver' in window))return;
  // Reveal sections as they scroll in; siblings in a group come in one after another.
  var groups=[['h2.sec,.lead-in,.pricing .intro,.walls h2,.walls p,.start-side h2,.start-side > p,.trust,.founder blockquote,.founder .by,.included-h',0],['.pains li',.08],['.who-grid > div',.1],['.step-t',0],['.grid12 > div',.04],['.plan',.1],['.included li',.04],['.faq details',.05],['.how-steps li',.08],['.lot',.07],['.road li',.08]];
  var obs=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');obs.unobserve(e.target);if(e.target.dataset.count)count(e.target);}});},{rootMargin:'0px 0px -8% 0px',threshold:.08});
  groups.forEach(function(g){var seen=new Map();document.querySelectorAll(g[0]).forEach(function(el){var k=el.parentNode,n=seen.get(k)||0;seen.set(k,n+1);el.classList.add('rv');el.style.setProperty('--d',(n*g[1]).toFixed(2)+'s');obs.observe(el);});});
  document.querySelectorAll('.step-v,.vs,.mono,.wiz,.demo-card').forEach(function(el){el.classList.add('rv','zoom');el.style.setProperty('--d','.12s');obs.observe(el);});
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

</body></html>`;
}
