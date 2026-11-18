// Lead pages and booking pages: defaults, validation, time math and the public HTML.
// Shared by the server (real pages) and the app (live preview), so they always match.

export const ACCENTS = { blue: '#0088c7', green: '#1e8a5a', navy: '#1f3a5f', terracotta: '#b4532a', black: '#151a20' };
export const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
export const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safeUrl = (u) => { try { const x = new URL(String(u)); return ['https:', 'http:', 'mailto:', 'tel:'].includes(x.protocol) ? x.href : ''; } catch { return ''; } };

export function newLeadPage(agent, n = 1) {
  const first = String(agent?.name || '').split(' ')[0] || 'me';
  return {
    id: 'lp' + Math.random().toString(36).slice(2, 10), slug: slugify((agent?.name || 'agent') + (n > 1 ? '-' + n : '')), agentId: agent?.id || null, side: 'res', active: true,
    title: `Work with ${first}`, intro: 'Buying, selling or just curious what your home is worth? Send a quick note and I’ll get back to you today.',
    links: [], form: { phone: 'required', message: 'optional', questions: [{ id: 'q1', label: 'I’m interested in', options: ['Buying', 'Selling', 'Both', 'Just looking'] }], button: 'Send', thanks: 'Thanks! I’ll reach out shortly.' },
    source: 'Instagram', tags: [], planId: '', showBooking: true, accent: 'blue', submissions: 0, created: new Date().toISOString(),
  };
}

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const TIMEZONES = [['America/Phoenix', 'Arizona'], ['America/Los_Angeles', 'Pacific'], ['America/Denver', 'Mountain'], ['America/Chicago', 'Central'], ['America/New_York', 'Eastern'], ['America/Anchorage', 'Alaska'], ['Pacific/Honolulu', 'Hawaii']];
export function newBooking(agent) {
  const first = String(agent?.name || '').split(' ')[0] || 'me';
  const day = [['09:00', '17:00']];
  return {
    id: 'bk-' + (agent?.id || 'u1'), agentId: agent?.id || null, slug: slugify(agent?.name || 'agent'), active: false, side: 'res',
    title: `Book a time with ${first}`, intro: 'Pick a time that works for you. You’ll get a confirmation email with the details.',
    tz: 'America/Phoenix', types: [{ id: 'consult', name: 'Buyer or seller consultation', mins: 30, location: 'Phone call' }, { id: 'tour', name: 'Home tour', mins: 60, location: 'We’ll confirm the address' }],
    hours: { 0: [], 1: day, 2: day, 3: day, 4: day, 5: day, 6: [] }, buffer: 15, notice: 4, days: 21, step: 30, source: 'Booking link', planId: '', accent: 'blue',
  };
}

/* ---------- time zones ---------- */
const fmtCache = new Map();
const fmt = (tz) => { if (!fmtCache.has(tz)) fmtCache.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' })); return fmtCache.get(tz); };
export function partsIn(ms, tz) {
  const p = Object.fromEntries(fmt(tz).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, wd: WEEKDAYS.indexOf(p.weekday) };
}
const offsetOf = (ms, tz) => { const p = partsIn(ms, tz); return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Math.floor(ms / 60000) * 60000; };
// Wall-clock time in a zone → epoch ms.
export function zoned(y, m, d, h, mi, tz) {
  const t = Date.UTC(y, m - 1, d, h, mi);
  let r = t - offsetOf(t, tz);
  const o2 = offsetOf(r, tz);
  if (t - o2 !== r) r = t - o2;
  return r;
}
const hm = (s) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
export const dayKey = (p) => `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;

// Open start times for one meeting type, grouped by day in the agent's time zone.
// busy: [{ start, end }] in ms (Groundwork appointments + their connected calendar).
export function openSlots(bk, type, busy, now) {
  const tz = bk.tz || 'America/Phoenix';
  const mins = Number(type.mins) || 30, step = Number(bk.step) || 30, buf = (Number(bk.buffer) || 0) * 60000;
  const earliest = now + (Number(bk.notice) || 0) * 3600000;
  const today = partsIn(now, tz);
  const out = [];
  for (let i = 0; i < Math.min(60, Number(bk.days) || 21); i++) {
    const base = new Date(Date.UTC(today.y, today.m - 1, today.d + i));
    const y = base.getUTCFullYear(), m = base.getUTCMonth() + 1, d = base.getUTCDate(), wd = base.getUTCDay();
    const times = [];
    for (const [a, b] of bk.hours?.[wd] || []) {
      for (let t = hm(a); t + mins <= hm(b); t += step) {
        const start = zoned(y, m, d, Math.floor(t / 60), t % 60, tz), end = start + mins * 60000;
        if (start < earliest) continue;
        if (busy.some((x) => start < x.end + buf && end > x.start - buf)) continue;
        times.push(start);
      }
    }
    if (times.length) out.push({ day: dayKey({ y, m, d }), wd, times });
  }
  return out;
}
export const fmtWhen = (ms, tz, opts) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...opts }).format(new Date(ms));
export const tzLabel = (tz) => (TIMEZONES.find((t) => t[0] === tz) || [tz, tz])[1] + ' time';

/* ---------- the public pages ---------- */
const BASE_CSS = (accent) => `
:root{--accent:${accent};--ink:#151a20;--muted:#5b6672;--rule:#dfe3e8;--paper:#f3f5f7}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 Figtree,system-ui,-apple-system,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased}
.wrap{max-width:560px;margin:0 auto;padding:28px 16px 40px}
.card{background:#fff;border:1px solid var(--rule);border-radius:16px;padding:26px 22px;box-shadow:0 1px 2px rgba(16,24,40,.04)}
.who{display:flex;align-items:center;gap:14px;margin-bottom:18px}
.av{width:56px;height:56px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center;font-weight:700;font-size:20px;flex:none}
.who b{display:block;font-size:18px}.who span{color:var(--muted);font-size:14px}
h1{font-size:26px;line-height:1.2;margin:0 0 8px;letter-spacing:-.01em}
p.intro{color:var(--muted);margin:0 0 20px;white-space:pre-line}
.links{display:grid;gap:10px;margin:0 0 22px}
.links a,.btn{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;border-radius:12px;font:inherit;font-weight:600;text-decoration:none;cursor:pointer;border:0;padding:12px 18px}
.links a{background:#fff;color:var(--ink);border:1.5px solid var(--ink)}
.links a.solid,.btn{background:var(--accent);color:#fff;border:0}
.quick{display:flex;gap:8px;margin:0 0 20px}.quick a{flex:1;text-align:center;padding:10px;border:1px solid var(--rule);border-radius:10px;color:var(--ink);text-decoration:none;font-weight:600;font-size:14px;background:#fff}
form{display:grid;gap:14px}
label{font-weight:600;font-size:14px;display:grid;gap:6px}
input,select,textarea{font:inherit;color:var(--ink);background:#fff;border:1px solid #c3cad2;border-radius:10px;padding:12px;width:100%}
input:focus,select:focus,textarea:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 22%,transparent)}
textarea{min-height:90px;resize:vertical}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.chips{display:flex;flex-wrap:wrap;gap:8px}.chips label{display:flex;align-items:center;gap:6px;font-weight:500;border:1px solid #c3cad2;border-radius:999px;padding:8px 14px;cursor:pointer}
.chips input{width:auto;margin:0;accent-color:var(--accent)}.chips label:has(input:checked){border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.err{background:#fdecea;color:#a3271f;border-radius:10px;padding:10px 12px;font-weight:500}
.done{text-align:center;padding:16px 0}.done h2{margin:0 0 6px}.done p{color:var(--muted);margin:0}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.fine{color:var(--muted);font-size:12.5px;text-align:center;margin:18px 0 0}.fine a{color:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media (max-width:420px){.row2{grid-template-columns:1fr}h1{font-size:23px}}`;
const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
export const pageShell = (title, accent, body, script = '') => shell(title, accent, body, script);
export const escHtml = esc;
const shell = (title, accent, body, script = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&display=swap"><style>${BASE_CSS(accent)}</style></head><body>${body}${script ? `<script>${script}</script>` : ''}</body></html>`;
const whoBlock = (agent, company) => `<div class="who"><div class="av" aria-hidden="true">${esc(initials(agent?.name))}</div><div><b>${esc(agent?.name || '')}</b><span>${esc(company || '')}</span></div></div>`;
const telHref = (p) => 'tel:' + String(p || '').replace(/[^\d+]/g, '');
const smsHref = (p) => 'sms:' + String(p || '').replace(/[^\d+]/g, '');

// page: lead page settings; ctx: { agent: { name, phone, email }, company, action, bookingUrl, preview }
export function leadPageHtml(page, ctx) {
  const accent = ACCENTS[page.accent] || ACCENTS.blue;
  const f = page.form || {};
  const ph = ctx.agent?.phone;
  const quick = ph || ctx.agent?.email ? `<div class="quick">${ph ? `<a href="${esc(telHref(ph))}">Call</a><a href="${esc(smsHref(ph))}">Text</a>` : ''}${ctx.agent?.email ? `<a href="mailto:${esc(ctx.agent.email)}">Email</a>` : ''}</div>` : '';
  const links = [
    ...(page.showBooking && ctx.bookingUrl ? [`<a class="solid" href="${esc(ctx.bookingUrl)}">Book a time</a>`] : []),
    ...(page.links || []).map((l) => safeUrl(l.url) && `<a href="${esc(safeUrl(l.url))}" rel="noopener" target="_blank">${esc(l.label || l.url)}</a>`).filter(Boolean),
  ];
  const q = (f.questions || []).filter((x) => x.label && (x.options || []).length).map((x) => `<fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;font-size:14px;margin-bottom:8px">${esc(x.label)}</legend><div class="chips">${x.options.map((o) => `<label><input type="radio" name="q_${esc(x.id)}" value="${esc(o)}"> ${esc(o)}</label>`).join('')}</div></fieldset>`).join('');
  const form = `<form id="lf" novalidate>
    <div class="row2"><label>First name<input name="first" autocomplete="given-name" required></label><label>Last name<input name="last" autocomplete="family-name"></label></div>
    <label>Email<input name="email" type="email" autocomplete="email" required></label>
    ${f.phone !== 'off' ? `<label>Phone${f.phone === 'required' ? '' : ' <span style="font-weight:400;color:var(--muted)">(optional)</span>'}<input name="phone" type="tel" autocomplete="tel"${f.phone === 'required' ? ' required' : ''}></label>` : ''}
    ${q}
    ${f.message !== 'off' ? `<label>Message${f.message === 'required' ? '' : ' <span style="font-weight:400;color:var(--muted)">(optional)</span>'}<textarea name="message"></textarea></label>` : ''}
    <div class="hp" aria-hidden="true"><label>Leave empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
    <div class="err" id="err" role="alert" hidden></div>
    <button class="btn" type="submit" id="go">${esc(f.button || 'Send')}</button>
    <p class="fine" style="margin:0">By sending, you agree to be contacted about your inquiry by phone, text or email. Reply STOP to texts to opt out.</p>
  </form>`;
  const body = `<main class="wrap"><div class="card">${whoBlock(ctx.agent, ctx.company)}<h1>${esc(page.title)}</h1>${page.intro ? `<p class="intro">${esc(page.intro)}</p>` : ''}${quick}${links.length ? `<div class="links">${links.join('')}</div>` : ''}${form}</div>
  <p class="fine">${esc(ctx.company || '')}${ctx.company ? ' · ' : ''}Powered by Groundwork</p></main>`;
  const script = ctx.preview ? '' : `(function(){var f=document.getElementById('lf'),e=document.getElementById('err'),b=document.getElementById('go');
f.addEventListener('submit',function(ev){ev.preventDefault();e.hidden=true;var d={};new FormData(f).forEach(function(v,k){d[k]=v;});
var miss=[].slice.call(f.querySelectorAll('[required]')).filter(function(i){return !i.value.trim();})[0];
if(miss){e.textContent='Fill in '+miss.parentNode.firstChild.textContent.trim().toLowerCase()+'.';e.hidden=false;miss.focus();return;}
if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(d.email.trim())){e.textContent='Check your email address.';e.hidden=false;f.email.focus();return;}
b.disabled=true;b.textContent='Sending…';
fetch(${JSON.stringify(ctx.action || '')},{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'That didn’t send. Try again.');});})
.then(function(){f.outerHTML='<div class="done" tabindex="-1" id="done"><h2>Sent</h2><p>'+${JSON.stringify(esc(f.thanks || 'Thanks! I’ll reach out shortly.'))}+'</p></div>';document.getElementById('done').focus();})
.catch(function(x){e.textContent=x.message;e.hidden=false;b.disabled=false;b.textContent=${JSON.stringify(f.button || 'Send')};});});})();`;
  return shell(`${page.title} — ${ctx.agent?.name || ''}`, accent, body, script);
}

// bk: booking settings; ctx: { agent, company, api, preview, slots? (preview) }
export function bookingPageHtml(bk, ctx) {
  const accent = ACCENTS[bk.accent] || ACCENTS.blue;
  const types = (bk.types || []).filter((t) => t.name);
  const body = `<main class="wrap"><div class="card">${whoBlock(ctx.agent, ctx.company)}<h1>${esc(bk.title)}</h1>${bk.intro ? `<p class="intro">${esc(bk.intro)}</p>` : ''}
  <div id="step1"><p style="font-weight:600;margin:0 0 10px">What would you like to meet about?</p><div class="links" id="types">${types.map((t) => `<a href="#" data-type="${esc(t.id)}">${esc(t.name)} · ${esc(t.mins)} min${t.location ? ` · ${esc(t.location)}` : ''}</a>`).join('')}</div></div>
  <div id="step2" hidden><p style="margin:0 0 4px"><a href="#" id="back" style="color:var(--muted)">‹ Back</a></p><p style="font-weight:600;margin:0 0 4px" id="tname"></p><p style="color:var(--muted);margin:0 0 14px;font-size:14px">Times shown in ${esc(tzLabel(bk.tz))}</p><div id="days"></div></div>
  <div id="step3" hidden><p style="margin:0 0 4px"><a href="#" id="back2" style="color:var(--muted)">‹ Pick another time</a></p><p style="font-weight:600;margin:0 0 14px" id="when"></p>
  <form id="bf" novalidate><div class="row2"><label>First name<input name="first" autocomplete="given-name" required></label><label>Last name<input name="last" autocomplete="family-name"></label></div>
  <label>Email<input name="email" type="email" autocomplete="email" required></label><label>Phone<input name="phone" type="tel" autocomplete="tel" required></label>
  <label>Anything to share beforehand? <span style="font-weight:400;color:var(--muted)">(optional)</span><textarea name="notes"></textarea></label>
  <div class="hp" aria-hidden="true"><label>Leave empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
  <div class="err" id="err" role="alert" hidden></div><button class="btn" type="submit" id="go">Confirm booking</button></form></div>
  <div id="done" hidden class="done" tabindex="-1"></div></div><p class="fine">${esc(ctx.company || '')}${ctx.company ? ' · ' : ''}Powered by Groundwork</p></main>
  <style>.day{margin:0 0 16px}.day b{display:block;margin:0 0 8px;font-size:15px}.times{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}.times button{font:inherit;font-weight:600;border:1.5px solid var(--accent);color:var(--accent);background:#fff;border-radius:10px;padding:10px 4px;cursor:pointer}.times button:hover{background:var(--accent);color:#fff}.more{font:inherit;background:none;border:0;color:var(--accent);font-weight:600;cursor:pointer;padding:6px 0}</style>`;
  if (ctx.preview) return shell(bk.title, accent, body);
  const script = `(function(){var API=${JSON.stringify(ctx.api)},TZ=${JSON.stringify(bk.tz || 'America/Phoenix')},type=null,slot=null;
var $=function(i){return document.getElementById(i);};
function show(n){['step1','step2','step3'].forEach(function(s,i){$(s).hidden=(i+1)!==n;});window.scrollTo(0,0);}
var dayF=new Intl.DateTimeFormat('en-US',{timeZone:TZ,weekday:'long',month:'long',day:'numeric'}),timeF=new Intl.DateTimeFormat('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit'});
[].forEach.call(document.querySelectorAll('[data-type]'),function(a){a.addEventListener('click',function(ev){ev.preventDefault();type=a.dataset.type;$('tname').textContent=a.textContent;$('days').innerHTML='<p style="color:var(--muted)">Loading open times…</p>';show(2);
fetch(API+'/slots?type='+encodeURIComponent(type)).then(function(r){return r.json();}).then(function(j){var days=j.days||[];if(!days.length){$('days').innerHTML='<p>No open times in the next few weeks. Call or email to set something up.</p>';return;}
$('days').innerHTML='';days.forEach(function(d,i){var w=document.createElement('div');w.className='day';w.hidden=i>6;var b=document.createElement('b');b.textContent=dayF.format(new Date(d.times[0]));w.appendChild(b);var g=document.createElement('div');g.className='times';
d.times.forEach(function(t){var x=document.createElement('button');x.type='button';x.textContent=timeF.format(new Date(t));x.addEventListener('click',function(){slot=t;$('when').textContent=dayF.format(new Date(t))+' at '+timeF.format(new Date(t));show(3);});g.appendChild(x);});w.appendChild(g);$('days').appendChild(w);});
if(days.length>7){var m=document.createElement('button');m.className='more';m.textContent='Show later dates';m.addEventListener('click',function(){[].forEach.call($('days').children,function(c){c.hidden=false;});m.remove();});$('days').appendChild(m);}
}).catch(function(){$('days').innerHTML='<p>Couldn’t load times. Refresh to try again.</p>';});});});
$('back').addEventListener('click',function(e){e.preventDefault();show(1);});$('back2').addEventListener('click',function(e){e.preventDefault();show(2);});
var f=$('bf'),e=$('err'),b=$('go');f.addEventListener('submit',function(ev){ev.preventDefault();e.hidden=true;var d={};new FormData(f).forEach(function(v,k){d[k]=v;});
var miss=[].slice.call(f.querySelectorAll('[required]')).filter(function(i){return !i.value.trim();})[0];if(miss){e.textContent='Fill in '+miss.parentNode.firstChild.textContent.trim().toLowerCase()+'.';e.hidden=false;miss.focus();return;}
if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(d.email.trim())){e.textContent='Check your email address.';e.hidden=false;f.email.focus();return;}
d.type=type;d.start=slot;b.disabled=true;b.textContent='Booking…';
fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw Object.assign(new Error(j.error||'That didn’t go through. Try again.'),{taken:r.status===409});return j;});})
.then(function(j){$('step3').hidden=true;var dn=$('done');dn.hidden=false;dn.innerHTML='<h2>You’re booked</h2><p></p>';dn.querySelector('p').textContent=$('when').textContent+'. '+(j.emailed?'A confirmation is on its way to '+d.email.trim()+'.':'See you then.');dn.focus();})
.catch(function(x){e.textContent=x.message;e.hidden=false;b.disabled=false;b.textContent='Confirm booking';if(x.taken){slot=null;}});});})();`;
  return shell(bk.title, accent, body, script);
}

export function messagePageHtml(title, text, accent = ACCENTS.blue, extra = '') {
  return shell(title, accent, `<main class="wrap"><div class="card"><h1>${esc(title)}</h1><p class="intro" style="margin:0">${esc(text)}</p>${extra}</div><p class="fine">Powered by Groundwork</p></main>`);
}
