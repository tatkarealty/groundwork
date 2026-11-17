// POST /api/v1/leads — websites and tools send new leads here with an API key.
import { KEYS_BLOB, findKey, normOrigin } from './apikeys.mjs';
import { normalize, applyLead } from './intake.mjs';

const PER_MINUTE = 60;

function cors(origin) {
  return origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
}
const json = (data, status, origin) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(origin) } });

function keyFrom(req, body) {
  const auth = req.headers.get('authorization') || '';
  if (/^bearer /i.test(auth)) return auth.slice(7).trim();
  if (/^basic /i.test(auth)) { try { return atob(auth.slice(6).trim()).split(':')[0]; } catch { return ''; } }
  return req.headers.get('x-api-key') || body.api_key || body.apiKey || body.key || '';
}

async function readBody(req) {
  const type = req.headers.get('content-type') || '';
  if (type.includes('application/json')) { try { return { form: false, data: (await req.json()) || {} }; } catch { return { form: false, data: null }; } }
  const fd = await req.formData().catch(() => null);
  const data = {};
  if (fd) for (const [k, v] of fd.entries()) if (typeof v === 'string') data[k] = v;
  return { form: true, data };
}

export async function handleLead(req, ctx) {
  const { store, db } = ctx;
  const reqOrigin = req.headers.get('origin');
  const self = new URL(req.url).origin;
  const origin = reqOrigin && reqOrigin !== self ? normOrigin(reqOrigin) : null;
  const keys = (await store.get(KEYS_BLOB, { type: 'json', consistency: 'strong' })) || {};

  if (req.method === 'OPTIONS') {
    const ok = origin && Object.values(keys).some((k) => !k.revoked && (k.origins || []).includes(origin));
    return new Response(null, { status: ok ? 204 : 403, headers: ok ? { ...cors(origin), 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Api-Key', 'Access-Control-Max-Age': '600' } : {} });
  }
  if (req.method !== 'POST') return json({ error: 'Send leads with POST.' }, 405, null);

  const { form, data } = await readBody(req);
  if (!data) return json({ error: 'The request body isn’t valid JSON.' }, 400, null);
  const key = findKey(keys, keyFrom(req, data));
  if (!key) return json({ error: 'Missing or invalid API key.' }, 401, null);

  // From a browser, the page's domain must be on this key's list.
  if (origin && !(key.origins || []).includes(origin)) {
    return json({ error: (key.origins || []).length ? `${origin} isn’t allowed to use this key.` : 'This key is for servers only. Add your website’s domain to the key in Groundwork to use it from a web form.' }, 403, null);
  }
  const allow = origin;

  // Spam trap: real visitors never fill hidden fields.
  if (data._gotcha || data.website_url) return json({ ok: true }, 200, allow);

  const minute = Math.floor(Date.now() / 60000);
  const rlKey = 'rl/' + key.id;
  const rl = (await store.get(rlKey, { type: 'json' })) || {};
  const n = rl.minute === minute ? rl.n + 1 : 1;
  if (n > PER_MINUTE) return json({ error: 'Too many leads at once. Try again in a minute.' }, 429, allow);
  await store.setJSON(rlKey, { minute, n });

  const lead = normalize(data);
  const rows = await db.all();
  const result = applyLead(rows, lead, key);
  if (result.error) return json({ error: result.error }, 400, allow);
  if (result.upserts.length) await db.upsert(result.upserts, 'api:' + key.name);
  if (result.deletes.length) await db.remove(result.deletes);
  if (result.created && ctx.hooks) await ctx.hooks('lead.created', { contactId: result.id, via: 'api:' + key.name }).catch(() => {});

  const fresh = (await store.get(KEYS_BLOB, { type: 'json', consistency: 'strong' })) || {};
  if (fresh[key.id]) { fresh[key.id].lastUsed = new Date().toISOString(); fresh[key.id].uses = (fresh[key.id].uses || 0) + 1; await store.setJSON(KEYS_BLOB, fresh); }

  // Plain HTML forms can send the visitor to a thank-you page.
  if (form && data.redirect) {
    const to = normOrigin(data.redirect) && (key.origins || []).includes(normOrigin(data.redirect)) ? data.redirect : null;
    if (to) return new Response(null, { status: 303, headers: { Location: to } });
  }
  return json({ ok: true, id: result.id, created: result.created }, result.created ? 201 : 200, allow);
}
