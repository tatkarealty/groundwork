// The Platform side of Groundwork: sign-up/demo requests from the public home page, and
// the platform admin's company list. The admin sees account-level facts only (name,
// owner, user count, status). No route here reads a company's CRM data, files or email.
import { randomBytes, createHash } from 'node:crypto';
import { MAIN, MAIN_NAME, ORGS_BLOB, REQUESTS_BLOB, loadOrgs, orgOf, scopeStore, prefixFor } from './tenant.mjs';
import { emailHtml, emailText } from './mail.mjs';
import { emptyState } from '../../src/seed.js';
import { toRecords } from '../../src/records.js';
import { planById } from '../../src/plans.js';
import { billingView } from './billing.mjs';
import { releaseUserNumber } from './phone.mjs';

const str = (v, max) => String(v ?? '').trim().slice(0, max);
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const normEmail = (e) => String(e || '').trim().toLowerCase();
const KINDS = { demo: 'Demo', signup: 'Sign-up' };
const WHO = ['Solo agent', 'Team', 'Brokerage', 'Other'];

const loadRequests = async (store) => (await store.get(REQUESTS_BLOB, { type: 'json', consistency: 'strong' })) || {};

/* ---------- public: request a demo / sign up ---------- */
export async function submitRequest(data, { store, now, ip, mail, notify, json }) {
  if (data.company_site || data._gotcha) return json({ ok: true }); // bots fill hidden fields
  const r = {
    name: str(data.name, 100), email: normEmail(data.email).slice(0, 200), phone: str(data.phone, 40),
    company: str(data.company, 120), who: WHO.includes(data.who) ? data.who : 'Other', size: str(data.size, 20),
    kind: KINDS[data.kind] ? data.kind : 'demo', plan: planById(data.plan) ? data.plan : null, message: str(data.message, 2000),
  };
  if (!r.name) return json({ error: 'Add your name.' }, 400);
  if (!EMAIL.test(r.email)) return json({ error: 'Add a valid email.' }, 400);
  // A few requests per hour per network is plenty for a real person.
  const rlKey = 'rlreq/' + createHash('sha256').update(String(ip || 'none')).digest('hex').slice(0, 24);
  const hour = Math.floor(now() / 3600e3);
  const rl = (await store.get(rlKey, { type: 'json' })) || {};
  const n = rl.hour === hour ? rl.n + 1 : 1;
  if (n > 5) return json({ error: 'Too many requests from your network. Try again later or email us.' }, 429);
  await store.setJSON(rlKey, { hour, n });
  const all = await loadRequests(store);
  const id = 'r' + randomBytes(5).toString('hex');
  all[id] = { id, ...r, status: 'new', created: new Date(now()).toISOString() };
  await store.setJSON(REQUESTS_BLOB, all);
  if (mail) {
    for (const to of notify) {
      const c = { heading: `New ${KINDS[r.kind].toLowerCase()} request`, lines: [`${r.name}${r.company ? ' · ' + r.company : ''} (${r.who}${r.size ? ', ' + r.size + ' agents' : ''})`, `${r.email}${r.phone ? ' · ' + r.phone : ''}`, ...(r.message ? [r.message] : [])], button: 'Open Platform', url: 'https://groundhq.app/#platform', footer: 'Sent from the Groundwork home page.' };
      await mail.send({ to, subject: `Groundwork ${KINDS[r.kind].toLowerCase()} request: ${r.name}`, html: emailHtml(c), text: emailText(c), replyTo: r.email }).catch(() => {});
    }
  }
  return json({ ok: true }, 201);
}

/* ---------- platform admin ---------- */
// New company's starting data: empty CRM with the owner as its first team member.
export function starterRecords(company, owner) {
  const s = emptyState();
  const u1 = { id: 'u1', name: owner.name, email: owner.email, role: 'Broker / Owner' };
  const swap = (x) => JSON.parse(JSON.stringify(x).replace(/Tatka Realty/g, company.replace(/["\\]/g, '')));
  return toRecords({ ...s, users: [u1], plans: swap(s.plans), templates: swap(s.templates) });
}

// Makes a company and its owner login. Used by the Platform page and by self-serve sign-up.
// Data goes in first, so the owner never lands in an empty, half-made workspace.
export async function createCompany({ store, dbFor, loadUsers, saveUsers, hashPassword, now, name, ownerName, email, plan, createdBy, requestId = null, extra = {}, password }) {
  const iso = new Date(now()).toISOString();
  const id = 'o' + randomBytes(5).toString('hex');
  const o = { id, name, status: 'active', plan: planById(plan) ? plan : null, created: iso, createdBy, requestId, ...extra };
  const db = dbFor(id);
  if (db) await db.upsert(starterRecords(name, { name: ownerName, email }), 'platform');
  const orgs = await loadOrgs(store);
  orgs[id] = o;
  await store.setJSON(ORGS_BLOB, orgs);
  const fresh = await loadUsers();
  fresh[email] = { email, name: ownerName, role: 'owner', org: id, team: null, sides: ['res', 'com'], ...(await hashPassword(password)), ver: 1, mustChange: true, created: iso, createdBy };
  await saveUsers(fresh);
  return { o, owner: fresh[email] };
}

export async function handlePlatform(route, method, data, deps) {
  const { store, me, json, now, hashPassword, tempPassword, saveUsers, loadUsers, dbFor, storageFor, mail, site } = deps;
  const users = await loadUsers();
  const orgs = await loadOrgs(store);
  const iso = () => new Date(now()).toISOString();
  const ownerOf = (id) => Object.values(users).find((u) => orgOf(u) === id && u.role === 'owner');
  const view = (o) => {
    const ow = ownerOf(o.id);
    return { id: o.id, name: o.name, status: o.status, plan: o.plan || null, created: o.created, users: Object.values(users).filter((u) => orgOf(u) === o.id).length, owner: ow ? { name: ow.name, email: ow.email, lastLogin: ow.lastLogin || null, pending: !!ow.mustChange && !ow.lastLogin } : null, requestId: o.requestId || null, billing: billingView(o, Object.values(users).filter((u) => orgOf(u) === o.id).length), pausedFor: o.pausedFor || null, commercial: o.commercial === true, founder: o.founder === true, trial: o.trial && !o.billing?.subscription ? { endsAt: o.trial.endsAt, over: Date.now() > Date.parse(o.trial.endsAt) } : null };
  };
  const invite = async (o, ow, pw) => {
    if (!mail) return false;
    const c = { heading: `Your Groundwork account is ready`, lines: [`Hi ${ow.name.split(' ')[0]}, ${me.name} set up ${o.name} on Groundwork — CRM, transactions and e-signing in one place.`, `Sign in with ${ow.email} and this temporary password: ${pw}`, 'You’ll pick your own password right away. After that, nobody else — including Groundwork staff — can see your leads or files.'], button: 'Sign in', url: site + '/login', footer: 'Questions? Reply to this email.' };
    return mail.send({ to: ow.email, subject: `Your Groundwork account for ${o.name}`, html: emailHtml(c), text: emailText(c), replyTo: me.email }).catch(() => false);
  };

  if (route === 'platform' && method === 'GET') {
    const requests = Object.values(await loadRequests(store)).sort((a, b) => b.created.localeCompare(a.created));
    const list = Object.values(orgs).filter((o) => o.status !== 'deleted').map(view).sort((a, b) => a.name.localeCompare(b.name));
    const mainUsers = Object.values(users).filter((u) => orgOf(u) === MAIN).length;
    return json({ companies: [{ id: MAIN, name: MAIN_NAME, status: 'active', main: true, users: mainUsers, owner: { name: me.name, email: me.email } }, ...list], requests, mail: !!mail });
  }
  if (method !== 'POST') return json({ error: 'Not found.' }, 404);

  if (route === 'platform/requests/update') {
    const all = await loadRequests(store);
    const r = all[str(data.id, 40)];
    if (!r) return json({ error: 'No such request.' }, 404);
    if (['new', 'contacted', 'declined'].includes(data.status)) r.status = data.status;
    if (data.note !== undefined) r.note = str(data.note, 1000);
    await store.setJSON(REQUESTS_BLOB, all);
    return json({ request: r });
  }

  if (route === 'platform/companies') {
    const name = str(data.name, 80), ownerName = str(data.ownerName, 100), email = normEmail(data.ownerEmail);
    if (!name) return json({ error: 'Name the company.' }, 400);
    if (!ownerName) return json({ error: 'Add the owner’s name.' }, 400);
    if (!EMAIL.test(email)) return json({ error: 'Add the owner’s email.' }, 400);
    if (users[email]) return json({ error: 'That email already has a Groundwork login. Use a different email for the owner.' }, 409);
    if (name.toLowerCase() === MAIN_NAME.toLowerCase() || Object.values(orgs).some((o) => o.status !== 'deleted' && o.name.toLowerCase() === name.toLowerCase())) return json({ error: 'There’s already a company with that name.' }, 409);
    const pw = tempPassword();
    const { o, owner } = await createCompany({ store, dbFor, loadUsers, saveUsers, hashPassword, now, name, ownerName, email, plan: data.plan, createdBy: me.email, requestId: str(data.requestId, 40) || null, password: pw });
    const id = o.id;
    if (o.requestId) { const all = await loadRequests(store); if (all[o.requestId]) { all[o.requestId].status = 'approved'; all[o.requestId].companyId = id; await store.setJSON(REQUESTS_BLOB, all); } }
    const emailed = data.sendEmail !== false ? await invite(o, owner, pw) : false;
    users[email] = owner;
    return json({ company: view(o), tempPassword: pw, emailed }, 201);
  }

  const o = orgs[str(data.id, 40)];
  if (!o || o.status === 'deleted') return json({ error: 'No such company.' }, 404);

  if (route === 'platform/companies/plan') {
    if (data.plan !== null && !planById(data.plan)) return json({ error: 'Pick a plan.' }, 400);
    o.plan = data.plan; o.planAt = iso();
    await store.setJSON(ORGS_BLOB, orgs);
    return json({ company: view(o) });
  }

  if (route === 'platform/companies/commercial') {
    o.commercial = data.on === true; o.commercialAt = iso();
    await store.setJSON(ORGS_BLOB, orgs);
    return json({ company: view(o) });
  }

  if (route === 'platform/companies/status') {
    if (!['active', 'suspended'].includes(data.status)) return json({ error: 'Pick active or paused.' }, 400);
    o.status = data.status; o.statusAt = iso();
    await store.setJSON(ORGS_BLOB, orgs);
    return json({ company: view(o) });
  }

  // Only while the owner has never signed in: once they have, their password is theirs alone.
  if (route === 'platform/companies/invite') {
    const fresh = await loadUsers();
    const ow = Object.values(fresh).find((u) => orgOf(u) === o.id && u.role === 'owner');
    if (!ow) return json({ error: 'This company has no owner login.' }, 400);
    if (!ow.mustChange || ow.lastLogin) return json({ error: `${ow.name} has already signed in, so only they can change their password.` }, 400);
    const pw = tempPassword();
    Object.assign(ow, await hashPassword(pw), { ver: ow.ver + 1 });
    await saveUsers(fresh);
    return json({ tempPassword: pw, emailed: await invite(o, ow, pw) });
  }

  if (route === 'platform/companies/delete') {
    if (str(data.confirm, 80).toLowerCase() !== o.name.toLowerCase()) return json({ error: 'Type the company name exactly to delete it.' }, 400);
    // Stop their Stripe subscription first, so a deleted company is never charged again.
    if (o.billing?.subscription && !['canceled', 'incomplete_expired'].includes(o.billing.status)) {
      if (!deps.stripe) return json({ error: 'This company pays through Stripe, but Stripe isn’t connected. Cancel the subscription in Stripe first.' }, 400);
      try { await deps.stripe.call('DELETE', 'subscriptions/' + o.billing.subscription); }
      catch (e) { if (e.status !== 404) return json({ error: 'Couldn’t cancel their Stripe subscription: ' + e.message }, 502); }
    }
    const db = dbFor(o.id), files = storageFor(o.id);
    if (db) await db.removeAll();
    let filesRemoved = 0;
    if (files) filesRemoved = await files.purge().catch((e) => { console.error('purge failed', o.id, e.message); return -1; });
    const scoped = scopeStore(store, o.id);
    for (const b of (await scoped.list()).blobs || []) await scoped.delete(b.key);
    const fresh = await loadUsers();
    for (const [e, u] of Object.entries(fresh)) if (orgOf(u) === o.id) { await releaseUserNumber(deps.tw || null, store, u); delete fresh[e]; }
    await saveUsers(fresh);
    orgs[o.id] = { id: o.id, name: o.name, status: 'deleted', created: o.created, deletedAt: iso(), deletedBy: me.email };
    await store.setJSON(ORGS_BLOB, orgs);
    return json({ ok: true, filesRemoved, prefix: prefixFor(o.id) });
  }

  return json({ error: 'Not found.' }, 404);
}
