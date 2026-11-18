// Public lead pages (/p/<slug>) and booking links (/b/<slug>), for every company.
// Another company's pages live under /o/<company>/p/... and /o/<company>/b/...
import { getStore } from '@netlify/blobs';
import { STORE } from '../lib/session.mjs';
import { orgFromPath, orgStatus, scopeStore } from '../lib/tenant.mjs';
import { mailContext } from '../lib/mail-env.mjs';
import { getMailbox } from '../lib/mail-core.mjs';
import { hasCalendar, busyTimes, addEvent, removeEvent } from '../lib/calendar.mjs';
import { handleLeadPage, handleBooking } from '../lib/capture-core.mjs';
import { handleReviewLink } from '../lib/review-core.mjs';
import { messagePageHtml } from '../../src/capture.js';
import { hooksFor } from '../lib/hooks.mjs';

const HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  // Lead pages can be embedded on an agent's own website; nothing else is loaded from elsewhere.
  'Content-Security-Policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors *",
};
const withHeaders = (r) => { const h = new Headers(r.headers); for (const [k, v] of Object.entries(HEADERS)) if (!h.has(k)) h.set(k, v); return new Response(r.body, { status: r.status, headers: h }); };

export default async (req) => {
  const url = new URL(req.url);
  const { org, path } = orgFromPath(url.pathname);
  const notFound = () => withHeaders(new Response(messagePageHtml('Page not found', 'Check the link and try again.'), { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  if (!org) return notFound();
  const raw = getStore({ name: STORE, consistency: 'strong' });
  const st = await orgStatus(raw, { org });
  if (st.blocked) return notFound();
  if (req.method === 'POST') { const o = req.headers.get('origin'); if (o && new URL(o).host !== url.host) return withHeaders(Response.json({ error: 'Cross-site request blocked.' }, { status: 403 })); }
  const mc = mailContext(url.origin, org);
  if (!mc.db) return withHeaders(new Response('Not available', { status: 503 }));
  const store = scopeStore(raw, org);
  const calCtx = { env: mc.env, kv: mc.kv, secret: mc.secret };
  const cal = async (email) => { const mb = await getMailbox(mc.kv, mc.secret, email).catch(() => null); return hasCalendar(mb) && !mb.error ? mb : null; };
  const calendar = {
    busy: async (email, from, to) => { const mb = await cal(email); return mb ? busyTimes(calCtx, mb, from, to) : []; },
    add: async (email, ev) => { const mb = await cal(email); return mb ? addEvent(calCtx, mb, ev) : null; },
    remove: async (email, id) => { const mb = await cal(email); if (mb) await removeEvent(calCtx, mb, id); },
  };
  const ctx = {
    db: mc.db, company: st.info.name, base: mc.origin, store, secret: mc.secret, mail: withFrom(mc, st.info.name), calendar,
    ip: req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || '',
    hooks: hooksFor(store, mc.db, st.info.name),
  };
  const parts = path.split('/').filter(Boolean);
  try {
    if (parts[0] === 'p') return withHeaders(await handleLeadPage(req, parts.slice(1), ctx));
    if (parts[0] === 'b') return withHeaders(await handleBooking(req, parts.slice(1), ctx));
    if (parts[0] === 'r') {
      // Review pages hold approve buttons, so they can't be framed by other sites.
      const res = withHeaders(await handleReviewLink(req, parts.slice(1), { ...ctx, storage: mc.storage }));
      res.headers.set('Content-Security-Policy', HEADERS['Content-Security-Policy'].replace('frame-ancestors *', "frame-ancestors 'none'"));
      return res;
    }
    return notFound();
  } catch (e) {
    console.error(e);
    return withHeaders(Response.json({ error: 'Something went wrong. Try again in a minute.' }, { status: 500 }));
  }
};

// Emails from these pages come from the company's name, at Groundwork's sending address.
function withFrom(mc, company) {
  if (!mc.mail) return null;
  const addr = (mc.fallbackFrom.match(/<([^>]+)>/) || [, mc.fallbackFrom])[1];
  if (!addr) return mc.mail;
  return { send: (m) => mc.mail.send({ ...m, from: `${String(company).replace(/[<>"]/g, '')} <${addr}>` }) };
}

export const config = { path: ['/p/*', '/b/*', '/r/*', '/o/*/p/*', '/o/*/b/*', '/o/*/r/*'] };
