// Self-serve sign-up and billing through Stripe.
//
//   Home page "Get started" → POST /api/billing/checkout → Stripe Checkout (card, 14-day trial)
//   → Stripe calls POST /api/billing/webhook → we create the company and its owner login and
//   email a one-time "set your password" link.
//
// Card numbers never touch Groundwork: Stripe's own pages take them. Prices are created in
// Stripe automatically the first time they're needed (looked up by lookup_key after that),
// so nothing has to be set up by hand in the Stripe dashboard except the customer portal.
import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { MAIN, ORGS_BLOB, loadOrgs, orgOf, isPlatformAdmin } from './tenant.mjs';
import { createCompany } from './platform-core.mjs';
import { makeSetupToken, SETUP_DAYS } from './setup-link.mjs';
import { emailHtml, emailText } from './mail.mjs';
import { PLANS, planById, monthly } from '../../src/plans.js';

export const TRIAL_DAYS = 14;
const PRICE_VER = 'v1';
const lookupKey = (id) => `gw_${id}_${PRICE_VER}`;
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const normEmail = (e) => String(e || '').trim().toLowerCase();
const iso = (sec) => (sec ? new Date(sec * 1000).toISOString() : null);

/* ---------- Stripe API (plain fetch, no SDK) ---------- */
function encode(obj, prefix, out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') encode(v, key, out);
    else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  }
  return out;
}

export function makeStripe(key, fetchImpl = fetch) {
  if (!key) return null;
  const call = async (method, path, params, idem) => {
    const body = params ? encode(params).join('&') : '';
    const url = 'https://api.stripe.com/v1/' + path + (method === 'GET' && body ? '?' + body : '');
    const r = await fetchImpl(url, { method, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/x-www-form-urlencoded', ...(idem ? { 'Idempotency-Key': idem } : {}) }, body: method === 'GET' ? undefined : body });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error?.message || `Stripe error ${r.status}`), { status: r.status, stripe: j.error || null });
    return j;
  };
  return { call, live: String(key).startsWith('sk_live_') || String(key).startsWith('rk_live_') };
}

// The Stripe price for a plan ('solo' | 'team' | 'brokerage') or for one extra user ('seat').
const priceCache = new Map();
export async function priceFor(stripe, id) {
  const k = lookupKey(id);
  if (priceCache.has(k)) return priceCache.get(k);
  const found = await stripe.call('GET', 'prices', { lookup_keys: [k], active: true, limit: 1 });
  let p = found.data?.[0];
  if (!p) {
    const plan = planById(id);
    const amount = id === 'seat' ? PLANS.find((x) => x.extra).extra : plan.price;
    p = await stripe.call('POST', 'prices', { currency: 'usd', unit_amount: amount * 100, recurring: { interval: 'month' }, lookup_key: k, transfer_lookup_key: true, product_data: { name: id === 'seat' ? 'Groundwork additional user' : `Groundwork ${plan.name}` }, metadata: { groundwork: id } }, 'gw-price-' + k);
  }
  priceCache.set(k, p.id);
  return p.id;
}
const planOfPrice = (price) => (/^gw_(solo|team|brokerage)_/.exec(price?.lookup_key || '') || [])[1] || null;
const isSeatPrice = (price) => /^gw_seat_/.test(price?.lookup_key || '');

/* ---------- webhook signatures ---------- */
export function verifySignature(raw, header, secret, now = Date.now, toleranceSec = 300) {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(String(header).split(',').map((p) => p.split('=')).filter((x) => x.length === 2).map(([k, v]) => [k.trim(), v.trim()]));
  const sigs = String(header).split(',').filter((p) => p.trim().startsWith('v1=')).map((p) => p.trim().slice(3));
  const t = Number(parts.t);
  if (!t || !sigs.length || Math.abs(now() / 1000 - t) > toleranceSec) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex'));
  return sigs.some((s) => { const b = Buffer.from(s); return b.length === want.length && timingSafeEqual(b, want); });
}

/* ---------- what an org's billing looks like ---------- */
// Copies a Stripe subscription onto the company record and decides whether the company is on.
export function applySubscription(o, sub) {
  const items = sub.items?.data || [];
  const planItem = items.find((it) => planOfPrice(it.price));
  const seatItem = items.find((it) => isSeatPrice(it.price));
  const plan = planOfPrice(planItem?.price) || o.billing?.plan || o.plan;
  const periodEnd = sub.current_period_end || planItem?.current_period_end || null;
  o.plan = plan;
  o.billing = {
    ...(o.billing || {}),
    customer: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id,
    subscription: sub.id, status: sub.status, plan,
    trialEnd: iso(sub.trial_end), periodEnd: iso(periodEnd),
    cancelAt: sub.cancel_at_period_end ? iso(sub.cancel_at || periodEnd) : iso(sub.cancel_at) || null,
    seats: seatItem?.quantity || 0, updated: new Date().toISOString(),
  };
  // Trialing, active and a short past-due grace keep the company on. Stripe moves an unpaid
  // subscription to 'unpaid' or 'canceled' after its retries; then the company pauses.
  const off = ['unpaid', 'canceled', 'incomplete_expired', 'paused'].includes(sub.status);
  if (off && o.status === 'active') { o.status = 'suspended'; o.pausedFor = 'billing'; o.statusAt = new Date().toISOString(); }
  if (!off && o.status === 'suspended' && o.pausedFor === 'billing') { o.status = 'active'; delete o.pausedFor; o.statusAt = new Date().toISOString(); }
  return o;
}

export function billingView(o, userCount) {
  const b = o?.billing;
  if (!b) return null;
  const m = monthly(b.plan, userCount);
  return { status: b.status, plan: b.plan, trialEnd: b.trialEnd, periodEnd: b.periodEnd, cancelAt: b.cancelAt, seats: b.seats, users: userCount, monthly: m?.price ?? null, included: planById(b.plan)?.users ?? null, extra: planById(b.plan)?.extra ?? null, paused: o.status === 'suspended' && o.pausedFor === 'billing' };
}

/* ---------- extra users: keep the subscription's seat count matching the company's logins ---------- */
export async function syncSeats({ store, stripe, org }) {
  if (!stripe || org === MAIN) return null;
  const orgs = await loadOrgs(store);
  const o = orgs[org];
  if (!o?.billing?.subscription) return null; // set up by hand on Platform: not billed here
  const plan = planById(o.plan);
  if (!plan?.extra) return null;
  const users = (await store.get('users', { type: 'json', consistency: 'strong' })) || {};
  const count = Object.values(users).filter((u) => orgOf(u) === org).length;
  const want = Math.max(0, count - plan.users);
  const sub = await stripe.call('GET', 'subscriptions/' + o.billing.subscription, { expand: ['items.data.price'] });
  const seat = (sub.items?.data || []).find((it) => isSeatPrice(it.price));
  if ((seat?.quantity || 0) === want) return want;
  if (seat && want === 0) await stripe.call('POST', `subscription_items/${seat.id}`, { quantity: 0, proration_behavior: 'create_prorations' });
  else if (seat) await stripe.call('POST', `subscription_items/${seat.id}`, { quantity: want, proration_behavior: 'create_prorations' });
  else await stripe.call('POST', 'subscription_items', { subscription: sub.id, price: await priceFor(stripe, 'seat'), quantity: want, proration_behavior: 'create_prorations' });
  const fresh = await loadOrgs(store);
  if (fresh[org]?.billing) { fresh[org].billing.seats = want; await store.setJSON(ORGS_BLOB, fresh); }
  return want;
}

/* ---------- public: start a sign-up ---------- */
export async function startCheckout(data, { store, stripe, now, ip, origin, json }) {
  if (!stripe) return json({ error: 'Online sign-up isn’t turned on yet. Send a request below and we’ll set you up.', code: 'off' }, 503);
  if (data.company_site) return json({ error: 'Something went wrong. Try again.' }, 400);
  const name = str(data.name, 100), email = normEmail(data.email).slice(0, 200), company = str(data.company, 80), phone = str(data.phone, 40);
  const plan = planById(data.plan);
  if (!plan) return json({ error: 'Pick a plan.' }, 400);
  if (!name) return json({ error: 'Add your name.' }, 400);
  if (!EMAIL.test(email)) return json({ error: 'Add a valid email.' }, 400);
  if (!company) return json({ error: 'Add your company or team name.' }, 400);
  if (data.agree !== true && data.agree !== 'on' && data.agree !== 'true') return json({ error: 'Agree to the Terms of Service to continue.' }, 400);
  const rlKey = 'rlcheckout/' + createHash('sha256').update(String(ip || 'none')).digest('hex').slice(0, 24);
  const hour = Math.floor(now() / 3600e3);
  const rl = (await store.get(rlKey, { type: 'json' })) || {};
  const n = rl.hour === hour ? rl.n + 1 : 1;
  if (n > 8) return json({ error: 'Too many tries from your network. Wait a bit and try again.' }, 429);
  await store.setJSON(rlKey, { hour, n });
  const users = (await store.get('users', { type: 'json', consistency: 'strong' })) || {};
  if (users[email]) return json({ error: 'That email already has a Groundwork login. Sign in instead, or use a different email.', code: 'exists' }, 409);
  const session = await stripe.call('POST', 'checkout/sessions', {
    mode: 'subscription',
    line_items: [{ price: await priceFor(stripe, plan.id), quantity: 1 }],
    customer_email: email,
    payment_method_collection: 'always',
    allow_promotion_codes: true,
    billing_address_collection: 'auto',
    subscription_data: { trial_period_days: TRIAL_DAYS, description: `Groundwork ${plan.name} for ${company}`, metadata: { plan: plan.id, company } },
    metadata: { groundwork: 'signup', name, company, phone, plan: plan.id, agreedAt: new Date(now()).toISOString() },
    success_url: origin + '/welcome?session={CHECKOUT_SESSION_ID}',
    cancel_url: origin + '/?plan=' + plan.id + '#start',
  });
  return json({ url: session.url });
}

const loadAllUsers = async (store) => (await store.get('users', { type: 'json', consistency: 'strong' })) || {};
async function tellAdmins({ store, mail, origin }, subject, lines) {
  if (!mail) return;
  for (const to of Object.values(await loadAllUsers(store)).filter(isPlatformAdmin).map((u) => u.email)) {
    const c = { heading: subject, lines, button: 'Open Platform', url: origin + '/#platform', footer: 'Groundwork billing' };
    await mail.send({ to, subject, html: emailHtml(c), text: emailText(c) }).catch(() => {});
  }
}

// Creates the company for a finished checkout. Safe to call more than once and from two
// places at the same time (Stripe's webhook and the welcome page): one company per checkout.
// Returns { state: 'done' | 'pending' | 'email-taken', org?, email }.
export async function provisionSignup(obj, deps) {
  const { store, stripe, now, mail, origin, dbFor, hashPassword } = deps;
  const mark = 'signup/' + obj.id;
  const email = normEmail(obj.customer_details?.email || obj.customer_email);
  const seen = await store.get(mark, { type: 'json', consistency: 'strong' });
  if (seen?.state === 'done' || seen?.state === 'email-taken') return { state: seen.state, org: seen.org || null, email, duplicate: true };
  // Someone else is creating it right now; a stuck attempt (crash) is retried after 2 minutes.
  if (seen?.state === 'starting' && now() - Date.parse(seen.at) < 120e3) return { state: 'pending', email, duplicate: true };
  await store.setJSON(mark, { at: new Date(now()).toISOString(), state: 'starting' });
  try {
    const md = obj.metadata || {};
    const sub = await stripe.call('GET', 'subscriptions/' + obj.subscription, { expand: ['items.data.price'] });
    if ((await loadAllUsers(store))[email]) {
      await store.setJSON(mark, { at: new Date(now()).toISOString(), state: 'email-taken', email });
      await tellAdmins(deps, 'Sign-up needs a look', [`${md.name} (${email}) paid for ${md.company}, but that email already has a Groundwork login, so no company was created.`, `Stripe customer ${obj.customer}. Set them up from Platform or refund the subscription in Stripe.`]);
      return { state: 'email-taken', email, skipped: 'email-taken' };
    }
    const name = await uniqueName(store, str(md.company, 80) || 'New company');
    const { o, owner } = await createCompany({ store, dbFor, loadUsers: () => loadAllUsers(store), saveUsers: (u) => store.setJSON('users', u), hashPassword, now, name, ownerName: str(md.name, 100) || email, email, plan: md.plan, createdBy: 'self-serve sign-up', password: randomBytes(24).toString('base64url'), extra: { phone: str(md.phone, 40) || null, agreedAt: md.agreedAt || null, signupSession: obj.id } });
    const orgs = await loadOrgs(store);
    applySubscription(orgs[o.id], sub);
    await store.setJSON(ORGS_BLOB, orgs);
    // The email is the backup way in (the welcome page lets them pick a password right away).
    const token = await makeSetupToken(store, email, { now, ms: SETUP_DAYS * 86400e3, purpose: 'welcome' });
    const trialEnd = orgs[o.id].billing.trialEnd;
    if (mail) {
      const c = { heading: `Welcome to Groundwork, ${owner.name.split(' ')[0]}`, lines: [`${name} is set up and ready.`, `Your sign-in email is ${email}. If you haven’t picked a password yet, use the button below — the link works once and expires in ${SETUP_DAYS} days. Already picked one? Sign in at ${origin}/login.`, trialEnd ? `Your free trial runs until ${new Date(trialEnd).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Phoenix' })}. You won’t be charged before then, and you can cancel anytime in Admin → Billing.` : 'You can manage your plan anytime in Admin → Billing.', 'Your company’s data is private: nobody outside your company can see your leads or files.'], button: 'Set your password', url: origin + '/setup?t=' + token, footer: 'Questions? Just reply to this email.' };
      await mail.send({ to: email, subject: 'Your Groundwork account is ready', html: emailHtml(c), text: emailText(c) }).catch((e) => console.error('welcome email', e.message));
    }
    await store.setJSON(mark, { at: new Date(now()).toISOString(), state: 'done', org: o.id });
    await tellAdmins(deps, `New sign-up: ${name}`, [`${owner.name} (${email}${md.phone ? ', ' + md.phone : ''}) started the ${planById(md.plan)?.name || md.plan} plan.`, trialEnd ? `Trial ends ${trialEnd.slice(0, 10)}.` : '']);
    return { state: 'done', org: o.id, email };
  } catch (e) {
    await store.delete(mark).catch(() => {}); // let the next try start fresh
    throw e;
  }
}

// The page Stripe sends people back to: once their company exists, hand them a one-time
// password link right there (once per checkout), so they can sign in without waiting for email.
export async function welcomeHandoff(sessionId, deps) {
  const { store, stripe, now, json } = deps;
  if (!stripe) return json({ state: 'off' }, 503);
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(String(sessionId || ''))) return json({ state: 'unknown' }, 404);
  let cs;
  try { cs = await stripe.call('GET', 'checkout/sessions/' + sessionId); } catch (e) { if (e.status === 404) return json({ state: 'unknown' }, 404); throw e; }
  if (cs.metadata?.groundwork !== 'signup' || cs.mode !== 'subscription') return json({ state: 'unknown' }, 404);
  if (cs.status !== 'complete') return json({ state: 'unpaid' });
  const r = await provisionSignup(cs, deps);
  if (r.state !== 'done') return json({ state: r.state, email: r.email });
  const mark = 'signup/' + cs.id;
  const m = (await store.get(mark, { type: 'json', consistency: 'strong' })) || {};
  const company = (await loadOrgs(store))[r.org]?.name || cs.metadata.company;
  const user = (await loadAllUsers(store))[r.email];
  // Hand out a link only once, and only while they haven't picked a password yet.
  if (m.handedOff || !user || !user.mustChange) return json({ state: 'ready', email: r.email, company, handedOff: true });
  await store.setJSON(mark, { ...m, handedOff: new Date(now()).toISOString() });
  const token = await makeSetupToken(store, r.email, { now, ms: 3600e3, purpose: 'welcome' });
  return json({ state: 'ready', email: r.email, company, name: user.name, token });
}

/* ---------- Stripe → Groundwork ---------- */
async function uniqueName(store, name) {
  const taken = new Set(Object.values(await loadOrgs(store)).filter((o) => o.status !== 'deleted').map((o) => o.name.toLowerCase()).concat('tatka realty'));
  if (!taken.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) if (!taken.has(`${name} (${i})`.toLowerCase())) return `${name} (${i})`;
}
const findOrg = (orgs, sub) => Object.values(orgs).find((o) => o.status !== 'deleted' && o.billing && (o.billing.subscription === sub.id || (o.billing.customer && o.billing.customer === sub.customer)));

export async function handleWebhook(raw, sig, deps) {
  const { store, stripe, secret, now, json, mail, origin, dbFor, hashPassword } = deps;
  if (!stripe || !secret) return json({ error: 'Billing is not configured.' }, 503);
  if (!verifySignature(raw, sig, secret, now)) return json({ error: 'Bad signature.' }, 400);
  let evt; try { evt = JSON.parse(raw); } catch { return json({ error: 'Bad JSON.' }, 400); }
  const obj = evt.data?.object || {};
  const loadUsers = () => loadAllUsers(store);

  if (evt.type === 'checkout.session.completed' && obj.mode === 'subscription' && obj.metadata?.groundwork === 'signup') {
    const r = await provisionSignup(obj, deps);
    return json({ ok: true, ...r });
  }

  if (evt.type?.startsWith('customer.subscription.')) {
    const orgs = await loadOrgs(store);
    const o = findOrg(orgs, obj);
    if (!o) return json({ ok: true, ignored: 'no company yet' }); // the checkout event creates it
    const before = { status: o.status, plan: o.plan };
    const sub = evt.type === 'customer.subscription.deleted' ? obj : await stripe.call('GET', 'subscriptions/' + obj.id, { expand: ['items.data.price'] });
    applySubscription(o, sub);
    await store.setJSON(ORGS_BLOB, orgs);
    if (o.plan !== before.plan) await syncSeats({ store, stripe, org: o.id }).catch((e) => console.error('seat sync', o.id, e.message));
    if (before.status !== o.status) await tellAdmins(deps, `${o.name} is ${o.status === 'active' ? 'back on' : 'paused for billing'}`, [`Stripe status: ${sub.status}.`]);
    return json({ ok: true });
  }

  if (evt.type === 'invoice.payment_failed') {
    const orgs = await loadOrgs(store);
    const o = Object.values(orgs).find((x) => x.billing?.customer === obj.customer);
    if (o && mail) {
      const owners = Object.values(await loadUsers()).filter((u) => orgOf(u) === o.id && u.role === 'owner');
      for (const u of owners) {
        const c = { heading: 'Your Groundwork payment didn’t go through', lines: [`We couldn’t charge the card on file for ${o.name}. Stripe will try again over the next few days.`, 'To keep your account on, update your card in Admin → Billing → Manage billing.'], button: 'Update payment', url: origin + '/#admin-billing', footer: 'Groundwork billing' };
        await mail.send({ to: u.email, subject: 'Action needed: update your Groundwork payment', html: emailHtml(c), text: emailText(c) }).catch(() => {});
      }
    }
    return json({ ok: true });
  }

  return json({ ok: true, ignored: evt.type });
}

/* ---------- signed-in owner: see billing, open Stripe's billing page ---------- */
export async function ownerBilling(route, method, { me, store, stripe, origin, json }) {
  const org = orgOf(me);
  if (me.role !== 'owner') return json({ error: 'Only the owner can see billing.' }, 403);
  if (org === MAIN) return json({ billing: null, main: true });
  const o = (await loadOrgs(store))[org];
  const users = (await store.get('users', { type: 'json' })) || {};
  const count = Object.values(users).filter((u) => orgOf(u) === org).length;
  if (route === 'status' && method === 'GET') return json({ billing: billingView(o, count), plan: o?.plan || null, users: count, enabled: !!stripe });
  if (route === 'portal' && method === 'POST') {
    if (!stripe || !o?.billing?.customer) return json({ error: 'Billing for this company is handled directly with Groundwork. Reply to any Groundwork email for changes.' }, 400);
    const s = await stripe.call('POST', 'billing_portal/sessions', { customer: o.billing.customer, return_url: origin + '/#admin-billing' });
    return json({ url: s.url });
  }
  return json({ error: 'Not found.' }, 404);
}
