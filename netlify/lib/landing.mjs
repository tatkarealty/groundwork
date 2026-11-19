// Public landing pages for search: /real-estate-crm and /follow-up-boss-alternative.
// Same look as the home page. Prices come from src/plans.js; Follow Up Boss prices are from
// its public pricing (checked November 2026, billed monthly). Re-check them before changing copy.
import ICONS from './icons.gen.mjs';
import { PLANS, FOUNDER, priceOf, extraOf } from '../../src/plans.js';

const SITE = 'https://groundhq.app';
const F = FOUNDER.active;
const [SOLO, TEAM, BROK] = PLANS;
const LOGO = (s = 28) => `<svg width="${s}" height="${s}" viewBox="0 0 26 26" aria-hidden="true"><rect x="1" y="3" width="24" height="5" rx="1.5" fill="#0099d7"/><rect x="4" y="10.5" width="18" height="5" rx="1.5" fill="#f4f6f8"/><rect x="7" y="18" width="12" height="5" rx="1.5" fill="#f4f6f8" opacity="0.45"/></svg>`;
const YES = '<svg class="yes" width="20" height="20" viewBox="0 0 24 24" aria-label="Yes"><circle cx="12" cy="12" r="11" fill="#0099d7"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const strip = (h) => h.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
// "$39/month (regular $59)" during the presale, "$59/month" after.
const price = (p) => (F ? `<b>$${priceOf(p, true)}</b>/month <s>$${p.price}</s>` : `<b>$${p.price}</b>/month`);
const priceText = (p) => `$${priceOf(p, F)}/month`;
const extra = (p) => `$${extraOf(p, F)}`;

const CSS = `
:root{--black:#000;--paper:#e5e5e5;--card:#fff;--ink:#151a20;--muted:#4e5966;--rule:#d0d4d9;--blue:#0099d7;--blue-ink:#0072a8}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:16.5px/1.6 'Figtree',system-ui,-apple-system,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased;overflow-x:hidden}
img{max-width:100%;height:auto;display:block}
a{color:var(--blue-ink)}
.wrap{width:min(1180px,100% - 32px);margin:0 auto}
.disp{font-family:'Archivo','Arial Narrow',system-ui,sans-serif;font-stretch:118%;font-weight:800;letter-spacing:-.01em;line-height:1.04}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:999px;padding:13px 24px;font:inherit;font-weight:600;cursor:pointer;text-decoration:none;white-space:nowrap;transition:background-color .2s,color .2s,box-shadow .2s}
.btn.blue{background:var(--blue);color:#fff}.btn.blue:hover{background:#0088c7}
.btn.ghost-w{color:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.7)}.btn.ghost-w:hover{background:#fff;color:#000}
.btn:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid var(--blue);outline-offset:3px}
.bar{background:var(--black);color:#fff;position:sticky;top:0;z-index:20}
.bar .wrap{display:flex;align-items:center;gap:14px;height:64px}
.brand{display:flex;align-items:center;gap:10px;color:#fff;text-decoration:none;font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:19px}
.bar nav{margin-left:auto;display:flex;align-items:center;gap:4px}
.bar nav a{color:#c9d1d9;text-decoration:none;font-weight:500;padding:8px 12px;border-radius:999px}
.bar nav a:hover{color:#fff}
.bar nav .btn{padding:9px 18px;color:#fff}
.hero{background:var(--black);color:#fff;padding:64px 0 72px;overflow:hidden}
.hero .wrap{display:grid;grid-template-columns:minmax(0,6fr) minmax(0,5fr);gap:56px;align-items:center}
.crumb{margin:0 0 22px;font-size:14.5px;color:#9aa4ae}.crumb a{color:#c9d1d9;text-decoration:none}.crumb a:hover{color:#fff}
.hero h1{font-size:clamp(36px,4.8vw,58px);margin:0}
.hero .lede{font-size:clamp(17px,1.6vw,20px);color:#c9d1d9;max-width:32em;margin:24px 0 30px}
.ctas{display:flex;gap:12px;flex-wrap:wrap}
.fine{color:#9aa4ae;font-size:14.5px;margin:18px 0 0}.fine s{opacity:.75}
.shot{border-radius:14px;overflow:hidden;border:1px solid #2a2f36;box-shadow:0 30px 80px rgba(0,153,215,.22)}
section.s{padding:88px 0 0}
section.s:last-of-type{padding-bottom:96px}
h2.sec{font-size:clamp(30px,4vw,50px);margin:0 0 14px}
.lead-in{color:var(--muted);font-size:18px;max-width:38em;margin:0 0 36px}
.split{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:56px;align-items:start}
.reasons{list-style:none;margin:0;padding:0;display:grid;gap:14px}
.reasons li{background:var(--card);border-radius:14px;padding:22px 24px;border:1px solid var(--rule)}
.reasons h3{margin:0 0 6px;font-size:19px}.reasons p{margin:0;color:var(--muted)}
.tbl-wrap{background:var(--card);border-radius:16px;border:1px solid var(--rule);overflow-x:auto}
table{border-collapse:collapse;width:100%;min-width:640px;font-size:15.5px}
th,td{text-align:left;padding:15px 20px;border-bottom:1px solid #e6e9ec;vertical-align:top}
thead th{font-size:15px;padding-top:20px;padding-bottom:16px}
thead th.gw{color:var(--blue-ink)}
tbody th{font-weight:600;width:30%}
td.gw{background:#f2f9fd}
thead th.gw{background:#f2f9fd;border-radius:0}
tr.group th{background:#f6f7f8;font-size:13.5px;color:var(--muted);font-weight:700;padding:10px 20px}
td .yes{vertical-align:-4px;margin-right:6px}
td s{color:var(--muted)}
tbody tr:last-child th,tbody tr:last-child td{border-bottom:0}
.note{color:var(--muted);font-size:13.5px;margin:14px 2px 0}
.steps{counter-reset:s;list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.steps li{background:var(--card);border-radius:14px;padding:22px;border:1px solid var(--rule);counter-increment:s}
.steps li::before{content:counter(s);display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--black);color:#fff;font-weight:700;margin:0 0 14px}
.steps h3{margin:0 0 6px;font-size:17.5px}.steps p{margin:0;color:var(--muted);font-size:15.5px}
.feat{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;background:var(--rule);border:1px solid var(--rule);border-radius:16px;overflow:hidden}
.feat > div{background:var(--card);padding:24px}
.feat h3{margin:0 0 6px;font-size:17.5px}.feat p{margin:0;color:var(--muted);font-size:15.5px}
.plans{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.plans > div{background:var(--card);border-radius:16px;padding:26px;border:1px solid var(--rule);display:flex;flex-direction:column}
.plans h3{margin:0 0 4px;font-size:20px}.plans .pr{font-size:17px;margin:6px 0 10px}.plans .pr b{font-family:'Archivo',sans-serif;font-stretch:118%;font-size:32px}
.plans .pr s{color:var(--muted);margin-left:6px}
.plans p{margin:0;color:var(--muted)}
.check{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.check li{display:grid;grid-template-columns:28px 1fr;gap:8px;background:var(--card);border:1px solid var(--rule);border-radius:12px;padding:16px 18px}
.check li .yes{margin-top:2px}
.check b{display:block}
.check span{color:var(--muted)}
.quote{background:var(--black);color:#fff;border-radius:18px;padding:40px;display:grid;grid-template-columns:auto 1fr;gap:32px;align-items:center}
.quote img{width:110px;height:110px;border-radius:50%;object-fit:cover}
.quote p{margin:0 0 10px;font-size:clamp(18px,2vw,23px);line-height:1.45}
.quote span{color:#9aa4ae}
.faq details{border-bottom:1px solid var(--rule);padding:4px 0}
.faq summary{list-style:none;cursor:pointer;font-weight:700;font-size:17.5px;padding:16px 36px 16px 0;position:relative}
.faq summary::-webkit-details-marker{display:none}
.faq summary::after{content:'+';position:absolute;right:4px;top:12px;font-size:24px;font-weight:500;color:var(--muted)}
.faq details[open] summary::after{content:'–'}
.faq details p{margin:0 0 18px;color:var(--muted);max-width:44em}
.band{background:var(--blue);color:#fff;border-radius:18px;padding:44px;display:flex;gap:28px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.band h2{font-size:clamp(28px,3.4vw,42px);margin:0 0 6px}.band p{margin:0;opacity:.9;font-size:17px}
.band .btn{background:#000;color:#fff}.band .btn:hover{background:#1b1f24}
.also{display:flex;gap:10px;flex-wrap:wrap;margin-top:22px}
.also a{background:var(--card);border:1px solid var(--rule);border-radius:999px;padding:9px 16px;text-decoration:none;color:var(--ink);font-weight:600;font-size:15px}
.also a:hover{border-color:var(--ink)}
.disclaim{color:var(--muted);font-size:13px;margin:28px 0 0}
footer{background:var(--black);color:#9aa4ae;padding:56px 0 34px;font-size:14.5px;margin-top:0}
footer .cols{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:32px}
footer h4{color:#fff;margin:0 0 10px;font-size:14px}
footer .cols a{color:#c9d1d9;text-decoration:none;display:block;padding:3px 0}
footer .cols a.brand{display:flex;color:#fff}
footer a:hover{color:#fff}
footer .legal{border-top:1px solid #23282e;margin-top:36px;padding-top:18px;font-size:13px}
footer .legal a{color:inherit}
@media (max-width:960px){.hero .wrap,.split{grid-template-columns:1fr;gap:32px}.steps{grid-template-columns:1fr 1fr}.feat,.plans{grid-template-columns:1fr 1fr}footer .cols{grid-template-columns:1fr 1fr}footer .cols > div:first-child{grid-column:1/-1}}
@media (max-width:600px){.hero{padding:44px 0 52px}.bar nav .hide-sm{display:none}.bar .wrap{height:58px;gap:8px}.brand{font-size:17px}.bar nav a{padding:8px}.bar nav .btn{padding:8px 14px;font-size:14.5px}.steps,.feat,.plans{grid-template-columns:1fr}.quote{grid-template-columns:1fr;padding:28px;gap:18px}.quote img{width:84px;height:84px}.band{padding:30px 24px}section.s{padding-top:64px}th,td{padding:13px 14px}}
`;

function shell({ path, title, desc, crumb, body, faq }) {
  const url = SITE + path;
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', '@id': url + '#page', url, name: title, description: desc, isPartOf: { '@id': SITE + '/#site' }, about: { '@type': 'SoftwareApplication', name: 'Groundwork', applicationCategory: 'BusinessApplication', url: SITE + '/' }, primaryImageOfPage: SITE + '/assets/home/og.jpg' },
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Groundwork', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: crumb, item: url }] },
    { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: strip(q), acceptedAnswer: { '@type': 'Answer', text: strip(a) } })) },
  ] };
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:type" content="website"><meta property="og:site_name" content="Groundwork">
<meta property="og:title" content="${title}"><meta property="og:description" content="${desc}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}/assets/home/og.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${desc}"><meta name="twitter:image" content="${SITE}/assets/home/og.jpg">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
${ICONS}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,700..800&family=Figtree:wght@400;500;600;700&display=swap">
<style>${CSS}</style></head><body>
<header class="bar"><div class="wrap">
  <a class="brand" href="/">${LOGO()}Groundwork</a>
  <nav><a class="hide-sm" href="/#features">Features</a><a class="hide-sm" href="/#pricing">Pricing</a><a href="/login">Sign in</a><a class="btn blue" href="/#start">Start free trial</a></nav>
</div></header>
<main>${body}
<section class="s faq"><div class="wrap split">
  <h2 class="disp sec">Questions.</h2>
  <div>${faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>
</div></section>
<section class="s"><div class="wrap">
  <div class="band"><div><h2 class="disp">Try Groundwork free for 14 days.</h2><p>${F ? `Founding member prices from ${priceText(SOLO)}, locked in while you stay subscribed.` : `Then from ${priceText(SOLO)}. Cancel anytime.`}</p></div>
  <a class="btn" href="/#start">Start your free trial</a></div>
  <div class="also">${LINKS.filter((l) => l[0] !== path).map(([p, t]) => `<a href="${p}">${t}</a>`).join('')}<a href="/#pricing">See pricing</a><a href="/#request">Book a demo</a></div>
</div></section>
</main>
<footer><div class="wrap">
  <div class="cols">
    <div><a class="brand" href="/">${LOGO(22)}Groundwork</a><p style="margin:12px 0 0;max-width:28em">CRM, transactions and e-signing for real estate agents, teams and brokerages.</p></div>
    <div><h4>Product</h4><a href="/#how">How it works</a><a href="/#features">Features</a><a href="/#pricing">Pricing</a></div>
    <div><h4>Compare</h4>${LINKS.map(([p, t]) => `<a href="${p}">${t}</a>`).join('')}</div>
    <div><h4>Get started</h4><a href="/#start">Start free trial</a><a href="/#request">Book a demo</a><a href="/login">Sign in</a></div>
  </div>
  <div class="legal">© ${new Date().getFullYear()} Groundwork · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></div>
</div></footer>
</body></html>`;
}

// Landing pages, in the order they appear in footers and the sitemap.
export const LINKS = [['/real-estate-crm', 'Real estate CRM'], ['/follow-up-boss-alternative', 'Follow Up Boss alternative']];

const hero = ({ crumb, h1, lede, img = 'crm.jpg', alt }) => `
<section class="hero"><div class="wrap">
  <div>
    <p class="crumb"><a href="/">Groundwork</a> / ${crumb}</p>
    <h1 class="disp">${h1}</h1>
    <p class="lede">${lede}</p>
    <div class="ctas"><a class="btn blue" href="/#start">Start your free trial</a><a class="btn ghost-w" href="/#request">Book a demo</a></div>
    <p class="fine">${F ? `Founding member presale: from <s>$${SOLO.price}</s> $${priceOf(SOLO, true)}/month. 14 days free, card required, cancel anytime.` : `14 days free, then from $${SOLO.price}/month. Cancel anytime.`}</p>
  </div>
  <div class="shot"><img src="/assets/home/${img}" alt="${alt}" width="2040" height="1230"></div>
</div></section>`;

const founderQuote = (text) => `
<section class="s"><div class="wrap"><div class="quote">
  <img src="/assets/home/austin.jpg" alt="Austin Tatka" width="400" height="400" loading="lazy">
  <div><p>“${text}”</p><span>Austin Tatka, designated broker, Tatka Realty, and founder of Groundwork</span></div>
</div></div></section>`;

/* ---------------- /follow-up-boss-alternative ---------------- */

const FUB_FAQ = [
  ['Can I move my contacts from Follow Up Boss?', 'Yes. Export your contacts from Follow Up Boss as a CSV file, then import it in Groundwork under Admin → Import / Export. Names, emails, phone numbers, stages, sources and tags come across.'],
  ['Can I keep my Follow Up Boss phone number?', 'Not yet. Each Groundwork user picks a new local business number for calls and texts. Moving an existing number over isn’t available yet.'],
  ['Is there a Groundwork mobile app?', 'Groundwork runs in your phone’s browser today, with nothing to install, and the pages your clients see are built for phones first. Follow Up Boss has native iPhone and Android apps; Groundwork’s are on the roadmap.'],
  ['Does Groundwork have as many integrations as Follow Up Boss?', 'No. Follow Up Boss connects to hundreds of lead sources and tools. Groundwork has a lead API for your website and sends new leads, bookings, transactions and finished signings to Zapier or any tool that accepts webhooks, which covers most lead sources.'],
  ['How much cheaper is Groundwork than Follow Up Boss?', `For a 10-person team, Groundwork Team is ${priceText(TEAM)} compared with $499/month for Follow Up Boss Pro, and it includes transaction files and e-signing. For one agent, Groundwork Solo is ${priceText(SOLO)} compared with $69/month for Follow Up Boss Grow (billed monthly).`],
  ['Is Groundwork affiliated with Follow Up Boss?', 'No. Groundwork is a separate company. Follow Up Boss is a trademark of its owner, used here only to compare the two products.'],
];

export function fubPage() {
  const body = `${hero({
    crumb: 'Follow Up Boss alternative',
    h1: 'The Follow Up Boss alternative with transactions and e-signing built in.',
    lede: 'Groundwork does what you use Follow Up Boss for (lead follow-up, smart lists, email, calls and texts) and keeps going after the client says yes: transaction files, broker review and e-signatures, in one system, for less.',
    alt: 'The Groundwork CRM dashboard with tasks, new leads and upcoming closings',
  })}

<section class="s"><div class="wrap split">
  <div><h2 class="disp sec">Why agents switch.</h2><p class="lead-in">Follow Up Boss is a strong CRM. But it stops at the lead, so most agents also pay for a transaction system and an e-sign account.</p></div>
  <ul class="reasons">
    <li><h3>One system for the whole deal</h3><p>The lead, the transaction file, the signed contract and the broker’s approval all sit on the same client. Nothing to copy between tools.</p></li>
    <li><h3>Team pricing that makes sense</h3><p>Groundwork Team is ${priceText(TEAM)} for 10 users, with each extra user ${extra(TEAM)}/month. Follow Up Boss Pro is $499/month for 10 users, then $49 per user.</p></li>
    <li><h3>Built by a working broker</h3><p>Groundwork was built to replace Follow Up Boss inside a real Phoenix brokerage, so the daily flow will feel familiar from day one.</p></li>
  </ul>
</div></section>

<section class="s"><div class="wrap">
  <h2 class="disp sec">Groundwork vs Follow Up Boss.</h2>
  <p class="lead-in">A side-by-side look at features and price.</p>
  <div class="tbl-wrap"><table>
    <thead><tr><th scope="col"></th><th scope="col" class="gw">Groundwork</th><th scope="col">Follow Up Boss</th></tr></thead>
    <tbody>
      <tr class="group"><th colspan="3" scope="colgroup">Lead CRM</th></tr>
      <tr><th scope="row">Lead inbox, sources and assignment rules</th><td class="gw">${YES}Included</td><td>${YES}Included</td></tr>
      <tr><th scope="row">Smart lists and action plans</th><td class="gw">${YES}Included</td><td>${YES}Included</td></tr>
      <tr><th scope="row">Email from your own Outlook or Gmail</th><td class="gw">${YES}Included, with opens and clicks</td><td>${YES}Included</td></tr>
      <tr><th scope="row">Business number for calls and texts</th><td class="gw">${YES}Included on every plan</td><td>Texting included; calling is an add-on on Grow</td></tr>
      <tr><th scope="row">Lead pages, QR sign-ins and booking links</th><td class="gw">${YES}Included</td><td>Through integrations</td></tr>
      <tr class="group"><th colspan="3" scope="colgroup">After the client says yes</th></tr>
      <tr><th scope="row">Transaction files with checklists and key dates</th><td class="gw">${YES}Included</td><td>Deal pipeline; files live in a separate tool</td></tr>
      <tr><th scope="row">Broker review of documents</th><td class="gw">${YES}Included, in-house or by email link</td><td>Separate tool</td></tr>
      <tr><th scope="row">E-signatures with completion certificate</th><td class="gw">${YES}Included</td><td>Separate tool, such as DocuSign or dotloop</td></tr>
      <tr class="group"><th colspan="3" scope="colgroup">Other</th></tr>
      <tr><th scope="row">Mobile</th><td class="gw">Phone browser, no install; native apps planned</td><td>${YES}Native iPhone and Android apps</td></tr>
      <tr><th scope="row">Integrations</th><td class="gw">Lead API, webhooks and Zapier</td><td>${YES}Hundreds of integrations</td></tr>
      <tr class="group"><th colspan="3" scope="colgroup">Price per month</th></tr>
      <tr><th scope="row">One agent</th><td class="gw">${price(SOLO)}</td><td>$69 (Grow)</td></tr>
      <tr><th scope="row">Team of 10</th><td class="gw">${price(TEAM)}</td><td>$499 (Pro)</td></tr>
      <tr><th scope="row">Brokerage of 30</th><td class="gw">${price(BROK)}</td><td>$1,000 (Platform)</td></tr>
      <tr><th scope="row">Each extra user</th><td class="gw"><b>${extra(TEAM)}</b></td><td>$49 on Pro, $20 on Platform</td></tr>
    </tbody>
  </table></div>
  <p class="note">Follow Up Boss prices are from its public pricing as of November 2026, billed monthly. Annual billing is lower. Check followupboss.com for current prices.${F ? ' Groundwork prices shown are founding member prices, locked in while you stay subscribed; regular prices are struck through.' : ''}</p>
</div></section>

<section class="s"><div class="wrap">
  <h2 class="disp sec">Switching takes an afternoon.</h2>
  <p class="lead-in">No migration project. Most agents are working in Groundwork the same day.</p>
  <ol class="steps">
    <li><h3>Start your trial</h3><p>Pick a plan and create your company. 14 days free.</p></li>
    <li><h3>Import your contacts</h3><p>Export a CSV from Follow Up Boss and import it under Admin → Import / Export.</p></li>
    <li><h3>Connect your inbox</h3><p>Link Outlook or Gmail so emails go out from your own address.</p></li>
    <li><h3>Pick your number</h3><p>Choose a local business number for calls and texts, then invite your team.</p></li>
  </ol>
</div></section>
${founderQuote('I ran my business on Follow Up Boss and still needed separate tools for transactions and signatures. I built Groundwork so the whole deal lives in one place.')}`;
  return shell({
    path: '/follow-up-boss-alternative',
    title: 'Follow Up Boss Alternative With Transactions and E-Signing | Groundwork',
    desc: `Looking for a Follow Up Boss alternative? Groundwork is a real estate CRM with lead follow-up, calls and texts, plus transaction files, broker review and e-signatures built in. From ${priceText(SOLO)}. 14 days free.`,
    crumb: 'Follow Up Boss alternative', body, faq: FUB_FAQ,
  });
}

/* ---------------- /real-estate-crm ---------------- */

const CRM_FAQ = [
  ['What is a real estate CRM?', 'A real estate CRM (customer relationship management system) keeps track of every lead and client: where they came from, every call, text and email, and what to do next. A good one tells you who to call today so no lead slips through.'],
  ['What should a real estate CRM include?', 'At minimum: one inbox for leads from every source, automatic follow-up plans, smart lists of who’s due for a call, email and texting from your own number, and a mobile-friendly way to work. Groundwork also includes transaction files, broker review and e-signatures, so you don’t need separate tools after the client says yes.'],
  ['How much does a real estate CRM cost?', `Most real estate CRMs cost $25 to $100 per agent per month, and team plans run several hundred dollars. Groundwork is ${priceText(SOLO)} for one agent, ${priceText(TEAM)} for a team of up to 10, and ${priceText(BROK)} for a brokerage of up to 30.`],
  ['Is Groundwork good for new agents?', 'Yes. Groundwork tells you who to call each day, starts a follow-up plan for every new lead, and gives you a lead page and booking link to share from day one. Solo is built for one agent running their own business.'],
  ['Does Groundwork work for teams and brokerages?', 'Yes. Owners, team leads and agents each see what they should, team by team. Leads are assigned by your rules, and brokers can review and approve transaction documents.'],
  ['Does Groundwork handle commercial real estate?', 'Groundwork is built for residential today. A commercial CRM add-on for leasing and sales is in progress and will be offered to companies that need both.'],
];

export function crmPage() {
  const feats = [
    ['One lead inbox', 'Website, Zillow, open houses and your own pages, tagged by source and assigned by your rules.'],
    ['Smart lists', 'A “Call today” list that only shows who’s due, plus keep-in-touch lists for past clients.'],
    ['Action plans', 'Calls, texts and emails scheduled by day for every new lead. Automatic emails go out on their own.'],
    ['Your own email and number', 'Email from Outlook or Gmail and a local business number for calls and texts, all logged on the lead.'],
    ['Lead pages and booking links', 'A link-in-bio page, open-house QR sign-ins and a booking link that fills your calendar.'],
    ['Teams and permissions', 'Owners, team leads and agents each see what they should. Reporting by agent and by source.'],
  ];
  const body = `${hero({
    crumb: 'Real estate CRM',
    h1: 'The real estate CRM that runs the whole deal.',
    lede: 'Groundwork is a CRM for real estate agents, teams and brokerages that follows a client from first call to closed file: lead follow-up, email, calls and texts, then the transaction, broker review and e-signatures.',
    alt: 'The Groundwork real estate CRM dashboard',
  })}

<section class="s"><div class="wrap">
  <h2 class="disp sec">Everything a real estate CRM should do.</h2>
  <p class="lead-in">The basics that keep leads from slipping, built for how agents actually work.</p>
  <div class="feat">${feats.map(([t, d]) => `<div><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
</div></section>

<section class="s"><div class="wrap split">
  <div><h2 class="disp sec">And what happens after yes.</h2><p class="lead-in">Most CRMs stop at the lead. Groundwork keeps going, so you don’t pay for a transaction system and an e-sign account on top.</p></div>
  <ul class="reasons">
    <li><h3>Transaction files</h3><p>The right checklist for each side, key dates that turn into tasks, and records kept for audits.</p></li>
    <li><h3>Broker review</h3><p>Approve or send back each document in-house, or email a review link to an outside broker with no account needed.</p></li>
    <li><h3>Built-in e-signing</h3><p>Signing order, identity checks, several documents in one request, and a completion certificate filed to the transaction.</p></li>
  </ul>
</div></section>

<section class="s"><div class="wrap">
  <h2 class="disp sec">Pricing for every size.</h2>
  <p class="lead-in">Every plan includes the CRM, transactions and e-signing. 14 days free.</p>
  <div class="plans">${PLANS.map((p) => `<div><h3>${p.name}</h3><div class="pr">${price(p)}</div><p>${p.users === 1 ? '1 user. ' : `Up to ${p.users} users, then ${extra(p)}/month each. `}${p.blurb}</p></div>`).join('')}</div>
  ${F ? '<p class="note">Founding member prices, locked in while you stay subscribed. Regular prices are struck through.</p>' : ''}
</div></section>

<section class="s"><div class="wrap split">
  <div><h2 class="disp sec">How to choose a real estate CRM.</h2><p class="lead-in">Six questions worth asking before you sign up for any of them.</p></div>
  <ul class="check">
    <li>${YES}<div><b>Will it tell me who to call today?</b><span>Lists that only show who’s due beat a long contact list you have to sort yourself.</span></div></li>
    <li>${YES}<div><b>Does follow-up start on its own?</b><span>Every new lead should get a plan and a first task the moment it arrives.</span></div></li>
    <li>${YES}<div><b>Can I email and text from my own address and number?</b><span>Clients answer people, not no-reply addresses. Every message should log on the lead.</span></div></li>
    <li>${YES}<div><b>What happens after the client says yes?</b><span>If the CRM stops at the lead, add the cost of a transaction system and e-signing.</span></div></li>
    <li>${YES}<div><b>What does it cost as my team grows?</b><span>Check the per-user price past the plan’s included users, not only the starting price.</span></div></li>
    <li>${YES}<div><b>Can I get my data out?</b><span>You should be able to export your contacts at any time.</span></div></li>
  </ul>
</div></section>
${founderQuote('I built Groundwork for my own brokerage because I was tired of paying for four tools that didn’t talk to each other. Now every deal lives in one place.')}`;
  return shell({
    path: '/real-estate-crm',
    title: 'Real Estate CRM for Agents, Teams and Brokerages | Groundwork',
    desc: `Groundwork is the all-in-one real estate CRM: lead follow-up, smart lists, email, calls and texts, plus transaction files, broker review and e-signatures. From ${priceText(SOLO)}. 14-day free trial.`,
    crumb: 'Real estate CRM', body, faq: CRM_FAQ,
  });
}

export const LANDING = { '/follow-up-boss-alternative': fubPage, '/real-estate-crm': crmPage };
