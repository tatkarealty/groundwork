// Webhooks: when something happens in a company's Groundwork, POST it to the URLs that
// company's owner set up (Zapier "Catch Hook", Make, their own server...). Each request is
// signed so the receiver can check it came from Groundwork.
import { createHmac, randomBytes } from 'node:crypto';

export const HOOKS_BLOB = 'webhooks';
export const EVENTS = {
  'lead.created': 'New lead or person added',
  'appointment.booked': 'Appointment booked from a booking link',
  'appointment.cancelled': 'Booking cancelled by the client',
  'transaction.opened': 'Transaction file opened',
  'signing.completed': 'Signing request completed',
};

// Only public https addresses: never this server's own network.
export function checkUrl(u) {
  let x; try { x = new URL(String(u)); } catch { return 'Enter a full https:// address.'; }
  if (x.protocol !== 'https:') return 'The address must start with https://';
  const h = x.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || /^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(':') || !h.includes('.')) return 'Use a public web address, not an IP or local name.';
  if (x.username || x.password) return 'Leave the user name and password out of the address.';
  return null;
}
export const newHook = (url, events, by) => ({ id: 'wh' + randomBytes(5).toString('hex'), url, events: events.filter((e) => EVENTS[e]), secret: 'whsec_' + randomBytes(24).toString('base64url'), created: new Date().toISOString(), by, last: null });
export const publicHook = ({ secret, ...h }) => ({ ...h, secretHint: secret.slice(0, 10) + '…' });
export const sign = (secret, t, body) => createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');

// What goes out for each kind of record (no internal fields).
export function contactPayload(c, users) {
  if (!c) return null;
  const agent = users.find((u) => u.id === c.agentId);
  return { id: c.id, firstName: c.first || '', lastName: c.last || '', email: c.emails?.[0]?.v || null, phone: c.phones?.[0]?.v || null, stage: c.stage || null, source: c.source || null, tags: c.tags || [], side: (c.sides || ['res'])[0] === 'com' ? 'commercial' : 'residential', agent: agent ? { name: agent.name, email: agent.email } : null, created: c.created || null };
}
export const txPayload = (t, users) => ({ id: t.id, name: t.name, type: t.type, side: t.side === 'com' ? 'commercial' : 'residential', status: t.status, contactId: t.contactId || null, agent: (users.find((u) => u.id === t.agentId) || null) && { name: users.find((u) => u.id === t.agentId).name, email: users.find((u) => u.id === t.agentId).email }, dates: t.dates || {} });

// Sends one event to every hook that wants it. store: the company's own blob space.
export async function deliver(store, event, data, { company, fetchImpl = fetch, only } = {}) {
  const hooks = (await store.get(HOOKS_BLOB, { type: 'json', consistency: 'strong' })) || {};
  const targets = Object.values(hooks).filter((h) => (only ? h.id === only : h.events.includes(event) || h.events.includes('*')));
  if (!targets.length) return [];
  const body = JSON.stringify({ id: 'evt_' + randomBytes(8).toString('hex'), event, created: new Date().toISOString(), company: company || null, data });
  const results = await Promise.all(targets.map(async (h) => {
    const t = Math.floor(Date.now() / 1000);
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 5000);
    try {
      const r = await fetchImpl(h.url, { method: 'POST', redirect: 'manual', signal: ctl.signal, headers: { 'Content-Type': 'application/json', 'User-Agent': 'Groundwork-Webhooks/1', 'X-Groundwork-Event': event, 'X-Groundwork-Signature': `t=${t},v1=${sign(h.secret, t, body)}` }, body });
      return { id: h.id, status: r.status, ok: r.ok };
    } catch (e) { return { id: h.id, status: 0, ok: false, error: e.name === 'AbortError' ? 'Timed out after 5 seconds' : 'Couldn’t connect' }; }
    finally { clearTimeout(timer); }
  }));
  // Record how the last delivery went, for the settings page.
  const fresh = (await store.get(HOOKS_BLOB, { type: 'json', consistency: 'strong' })) || {};
  for (const r of results) if (fresh[r.id]) fresh[r.id].last = { at: new Date().toISOString(), event, status: r.status, ok: r.ok, error: r.error || null };
  await store.setJSON(HOOKS_BLOB, fresh).catch(() => {});
  return results;
}

// A hooks(event, data) function for one company, expanding ids into full payloads.
export function hooksFor(store, db, company, fetchImpl) {
  return async (event, d) => {
    const hooks = (await store.get(HOOKS_BLOB, { type: 'json' })) || {};
    if (!Object.values(hooks).some((h) => h.events.includes(event))) return [];
    const users = (await db.list('users')).map((r) => r.data);
    let data = d;
    if (d.contactId && event === 'lead.created') data = { ...contactPayload((await db.get('contacts', d.contactId))?.data, users), via: d.via || null };
    else if (d.contactId) data = { ...d, contact: contactPayload((await db.get('contacts', d.contactId))?.data, users) };
    return deliver(store, event, data, { company, fetchImpl });
  };
}
