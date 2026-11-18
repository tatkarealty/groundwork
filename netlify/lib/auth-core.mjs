// Login, logout, password changes and user management.
// `deps.store` is a Netlify Blobs store (or a test double with get/setJSON/delete).
import { scrypt as _scrypt, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { signSession, sessionCookie, clearCookie, currentUser, SECURITY_HEADERS } from './session.mjs';
import { KEYS_BLOB, newKey, normOrigin, publicKey } from './apikeys.mjs';
import { MAIN, orgOf, orgStatus, scopeStore, isPlatformAdmin, applyAddOns } from './tenant.mjs';
import { submitRequest, handlePlatform } from './platform-core.mjs';
import { HOOKS_BLOB, EVENTS, checkUrl, newHook, publicHook, deliver } from './hooks.mjs';
import { makeSetupToken, useSetupToken, RESET_HOURS } from './setup-link.mjs';
import { releaseUserNumber } from './phone.mjs';
import { emailHtml, emailText } from './mail.mjs';
import { loadOrgs } from './tenant.mjs';
import { planById } from '../../src/plans.js';

const scrypt = promisify(_scrypt);
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const MIN_PW = 10;

export async function hashPassword(password, salt = randomBytes(16).toString('base64')) {
  const key = await scrypt(String(password).normalize('NFKC'), salt, 32, SCRYPT);
  return { salt, hash: key.toString('base64') };
}
async function checkPassword(password, user) {
  const { hash } = await hashPassword(password, user.salt);
  const a = Buffer.from(hash, 'base64');
  const b = Buffer.from(user.hash, 'base64');
  return a.length === b.length && timingSafeEqual(a, b);
}
const DUMMY = { salt: 'groundwork-dummy-salt', hash: Buffer.alloc(32).toString('base64') };

// Unambiguous characters so temp passwords are easy to read out loud.
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
export function tempPassword(len = 14) {
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHA[randomInt(ALPHA.length)];
  return s.slice(0, 4) + '-' + s.slice(4, 9) + '-' + s.slice(9);
}

const normEmail = (e) => String(e || '').trim().toLowerCase();
export const SIDES = ['res', 'com'];
// Owners always see both sides. Logins made before sides existed default to both.
export const sidesOf = (u) => (u.resOnly ? ['res'] : u.role === 'owner' || !Array.isArray(u.sides) ? [...SIDES] : u.sides.filter((x) => SIDES.includes(x)));
const cleanSides = (v) => { const a = (Array.isArray(v) ? v : []).filter((x) => SIDES.includes(x)); return a.length ? [...new Set(a)] : null; };
export const ROLES = ['owner', 'lead', 'agent'];
export const TEAMS_BLOB = 'teams';
const cleanRole = (v) => (ROLES.includes(v) ? v : 'agent');
const publicUser = (u) => ({ org: orgOf(u), email: u.email, name: u.name, role: u.role, team: u.team || null, sides: sidesOf(u), mustChange: !!u.mustChange, created: u.created, lastLogin: u.lastLogin || null });

const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json', ...extra } });
const redirect = (to, cookie) => {
  const h = new Headers({ ...SECURITY_HEADERS, Location: to });
  if (cookie) h.append('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers: h });
};

async function readBody(req) {
  const type = req.headers.get('content-type') || '';
  if (type.includes('application/json')) {
    try { return { form: false, data: await req.json() }; } catch { return { form: false, data: {} }; }
  }
  const fd = await req.formData().catch(() => null);
  const data = {};
  if (fd) for (const [k, v] of fd.entries()) data[k] = String(v);
  return { form: true, data };
}

// Blocks cross-site form posts (on top of SameSite=Lax cookies).
export function sameOrigin(req) {
  const origin = req.headers.get('origin');
  if (!origin) return true; // same-origin navigations from some browsers omit it
  // Pages that hide their address (no-referrer) send "Origin: null"; the browser's own
  // Sec-Fetch-Site header still says whether the request came from this site.
  if (origin === 'null') return req.headers.get('sec-fetch-site') === 'same-origin';
  try { return new URL(origin).host === new URL(req.url).host; } catch { return false; }
}

export async function handle(req, deps) {
  const { store: rootStore, secret, ownerSeed } = deps;
  const store = rootStore; // global keys: users, orgs, requests, sign-in lockouts
  const now = deps.now || Date.now;
  if (!secret) return json({ error: 'Sign-in is not configured.' }, 503);

  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/auth\/?/, '').replace(/\/$/, '');
  const method = req.method.toUpperCase();

  async function loadUsers() {
    let users = await store.get('users', { type: 'json', consistency: 'strong' });
    if ((!users || !Object.keys(users).length) && ownerSeed) {
      const seed = typeof ownerSeed === 'string' ? JSON.parse(ownerSeed) : ownerSeed;
      const email = normEmail(seed.email);
      users = { [email]: { email, name: seed.name || email, role: 'owner', salt: seed.salt, hash: seed.hash, ver: 1, mustChange: true, created: new Date(now()).toISOString() } };
      await store.setJSON('users', users);
    }
    return users || {};
  }
  const saveUsers = (users) => store.setJSON('users', users);

  if (method !== 'GET' && !sameOrigin(req)) return json({ error: 'Cross-site request blocked.' }, 403);

  /* ---- sign in ---- */
  if (route === 'login' && method === 'POST') {
    const { data } = await readBody(req);
    const email = normEmail(data.email);
    const password = String(data.password || '');
    if (!email || !password) return redirect('/login?error=missing');
    const failKey = 'fail/' + email;
    const fails = (await store.get(failKey, { type: 'json', consistency: 'strong' })) || { n: 0, until: 0 };
    if (fails.until > now()) return redirect('/login?error=locked');
    const users = await loadUsers();
    const user = users[email];
    const ok = user ? await checkPassword(password, user) : (await checkPassword(password, DUMMY), false);
    if (!ok) {
      const n = (fails.until && fails.until <= now() ? 0 : fails.n) + 1;
      await store.setJSON(failKey, n >= MAX_FAILS ? { n: 0, until: now() + LOCK_MS } : { n, until: 0 });
      return redirect(n >= MAX_FAILS ? '/login?error=locked' : '/login?error=invalid');
    }
    if (fails.n) await store.delete(failKey);
    const st = await orgStatus(store, user);
    if (st.blocked && st.blocked !== 'trial') return redirect('/login?error=' + (st.blocked === 'suspended' ? 'paused' : 'closed'));
    user.lastLogin = new Date(now()).toISOString();
    await saveUsers(users);
    return redirect('/', sessionCookie(await signSession({ e: email, v: user.ver }, secret, now())));
  }

  /* ---- sign out ---- */
  if (route === 'logout' && method === 'POST') return redirect('/', clearCookie());

  /* ---- public: demo / sign-up request from the home page ---- */
  if (route === 'request' && method === 'POST') {
    const { data } = await readBody(req);
    const notify = Object.values(await loadUsers()).filter(isPlatformAdmin).map((u) => u.email);
    return submitRequest(data, { store, now, ip: req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for'), mail: deps.mail, notify, json });
  }

  /* ---- public: set a password from a one-time emailed link ---- */
  if (route === 'setup' && method === 'POST') {
    const { data } = await readBody(req);
    const t = String(data.t || '');
    const back = (code) => redirect('/setup?t=' + encodeURIComponent(t) + '&error=' + code);
    const next = String(data.next || ''), confirm = String(data.confirm || '');
    if (next.length < MIN_PW) return back('short');
    if (next !== confirm) return back('match');
    const tok = await useSetupToken(store, t, now);
    if (!tok) return redirect('/setup?error=expired');
    const users = await loadUsers();
    const u = users[tok.email];
    if (!u) return redirect('/setup?error=expired');
    Object.assign(u, await hashPassword(next), { ver: u.ver + 1, mustChange: false, lastLogin: new Date(now()).toISOString() });
    await saveUsers(users);
    await store.delete('fail/' + u.email).catch(() => {});
    return redirect('/', sessionCookie(await signSession({ e: u.email, v: u.ver }, secret, now())));
  }

  /* ---- public: forgot password → emails a one-hour link. Same answer whether or not the email exists. ---- */
  if (route === 'forgot' && method === 'POST') {
    const { data } = await readBody(req);
    const email = normEmail(data.email).slice(0, 200);
    const done = redirect('/forgot?sent=1');
    const users = await loadUsers();
    const u = users[email];
    if (!u || !deps.mail) return done;
    const rlKey = 'rlforgot/' + email, hour = Math.floor(now() / 3600e3);
    const rl = (await store.get(rlKey, { type: 'json' })) || {};
    const n = rl.hour === hour ? rl.n + 1 : 1;
    await store.setJSON(rlKey, { hour, n });
    if (n > 3) return done;
    const token = await makeSetupToken(store, email, { now, ms: RESET_HOURS * 3600e3, purpose: 'reset' });
    const c = { heading: 'Reset your Groundwork password', lines: [`Hi ${String(u.name || '').split(' ')[0] || 'there'}, use the button below to pick a new password. The link works once and expires in 1 hour.`, 'If you didn’t ask for this, ignore this email. Your password won’t change.'], button: 'Pick a new password', url: new URL(req.url).origin + '/setup?t=' + token, footer: 'Groundwork' };
    await deps.mail.send({ to: email, subject: 'Reset your Groundwork password', html: emailHtml(c), text: emailText(c) }).catch(() => {});
    return done;
  }

  /* everything below needs a signed-in user */
  const me = await currentUser(req, secret, loadUsers);
  if (!me) return json({ error: 'Not signed in.' }, 401);
  const st = await orgStatus(store, me);
  if (st.blocked) return json({ error: st.blocked === 'trial' ? 'Your free trial has ended. Add a card in Billing to keep going.' : 'This company’s account isn’t active.' }, 403);
  applyAddOns(me, st.info);
  const myOrg = orgOf(me);
  const sameOrg = (u) => orgOf(u) === myOrg;
  // Teams and API keys live in the company's own blob space.
  const ostore = scopeStore(rootStore, myOrg);

  const loadTeams = async () => (await ostore.get(TEAMS_BLOB, { type: 'json', consistency: 'strong' })) || {};
  if (route === 'me' && method === 'GET') {
    const team = me.team ? (await loadTeams())[me.team] || null : null;
    return json({ ...publicUser(me), company: { id: myOrg, name: st.info.name }, platform: isPlatformAdmin(me), teamInfo: team ? { id: team.id, name: team.name, external: !!team.external } : null });
  }

  /* ---- change own password ---- */
  if (route === 'password' && method === 'POST') {
    const { form, data } = await readBody(req);
    const fail = (code, message) => (form ? redirect('/?pwerror=' + code) : json({ error: message, code }, 400));
    const { current = '', next = '', confirm = '' } = data;
    if (!(await checkPassword(current, me))) return fail('current', 'Your current password is wrong.');
    if (String(next).length < MIN_PW) return fail('short', `The new password needs at least ${MIN_PW} characters.`);
    if (next !== confirm) return fail('match', 'The new passwords don’t match.');
    if (next === current) return fail('same', 'Pick a password different from your current one.');
    const users = await loadUsers();
    const u = users[me.email];
    Object.assign(u, await hashPassword(next), { ver: u.ver + 1, mustChange: false });
    await saveUsers(users);
    const cookie = sessionCookie(await signSession({ e: u.email, v: u.ver }, secret, now()));
    return form ? redirect('/', cookie) : json({ ok: true }, 200, { 'Set-Cookie': cookie });
  }

  if (me.mustChange) return json({ error: 'Set a new password first.' }, 403);

  /* ---- teams (owner manages; team leads can see their own) ---- */
  if (route.startsWith('teams')) {
    const teams = await loadTeams();
    const users = await loadUsers();
    const withCounts = (t) => ({ ...t, members: Object.values(users).filter((u) => sameOrg(u) && u.team === t.id).length, leads: Object.values(users).filter((u) => sameOrg(u) && u.team === t.id && u.role === 'lead').map((u) => u.name) });
    if (route === 'teams' && method === 'GET') {
      const list = Object.values(teams).filter((t) => me.role === 'owner' || t.id === me.team).map(withCounts).sort((a, b) => a.name.localeCompare(b.name));
      return json(list);
    }
    if (me.role !== 'owner') return json({ error: 'Only the owner can manage teams.' }, 403);
    const { data } = await readBody(req);
    if (route === 'teams' && method === 'POST') {
      const name = String(data.name || '').trim().slice(0, 60);
      if (!name) return json({ error: 'Name the team.' }, 400);
      if (Object.values(teams).some((t) => t.name.toLowerCase() === name.toLowerCase())) return json({ error: 'There’s already a team with that name.' }, 409);
      const id = 't' + randomBytes(5).toString('hex');
      teams[id] = { id, name, external: !!data.external, created: new Date(now()).toISOString() };
      await ostore.setJSON(TEAMS_BLOB, teams);
      return json({ team: withCounts(teams[id]) }, 201);
    }
    const t = teams[String(data.id || '')];
    if (!t) return json({ error: 'No such team.' }, 404);
    if (route === 'teams/update' && method === 'POST') {
      if (data.name !== undefined) { const name = String(data.name).trim().slice(0, 60); if (!name) return json({ error: 'Name the team.' }, 400); t.name = name; }
      if (data.external !== undefined) t.external = !!data.external;
      await ostore.setJSON(TEAMS_BLOB, teams);
      return json({ team: withCounts(t) });
    }
    if (route === 'teams/remove' && method === 'POST') {
      if (Object.values(users).some((u) => sameOrg(u) && u.team === t.id)) return json({ error: 'Move or remove everyone on this team first.' }, 400);
      delete teams[t.id];
      await ostore.setJSON(TEAMS_BLOB, teams);
      return json({ ok: true });
    }
  }

  /* ---- logins: the owner manages everyone; a team lead manages the agents on their team ---- */
  if (route.startsWith('users')) {
    const isOwner = me.role === 'owner', isLead = me.role === 'lead' && !!me.team;
    if (!isOwner && !isLead) return json({ error: 'Only the owner or a team lead can manage logins.' }, 403);
    const users = await loadUsers();
    const teams = await loadTeams();
    const mySides = sidesOf(me);
    const onMyTeam = (u) => sameOrg(u) && (isOwner || (u.team === me.team && u.role === 'agent'));
    if (route === 'users' && method === 'GET') return json(Object.values(users).filter((u) => sameOrg(u) && (isOwner || u.team === me.team)).map(publicUser).sort((a, b) => a.name.localeCompare(b.name)));
    const { data } = await readBody(req);
    const email = normEmail(data.email);
    // A lead can only give out sides they have themselves.
    const sidesFor = (v) => { const sd = cleanSides(v); return sd && !isOwner ? (sd.every((x) => mySides.includes(x)) ? sd : null) : sd; };
    if (route === 'users' && method === 'POST') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Enter a valid email.' }, 400);
      if (users[email]) return json({ error: 'That email already has a login.' }, 409);
      // Self-serve companies: a plan with no extra-user price (Solo) stops at its login count.
      const bill = myOrg === MAIN ? null : (await loadOrgs(store))[myOrg];
      const pl = bill?.billing ? planById(bill.plan) : null;
      if (pl && !pl.extra && Object.values(users).filter(sameOrg).length >= pl.users) return json({ error: `The ${pl.name} plan includes ${pl.users} login${pl.users === 1 ? '' : 's'}. Switch to the Team plan in Admin → Billing to add people.`, code: 'plan_limit' }, 402);
      const role = isOwner ? cleanRole(data.role) : 'agent';
      const team = isOwner ? (data.team && teams[data.team] ? data.team : null) : me.team;
      if (role === 'lead' && !team) return json({ error: 'Put a team lead on a team.' }, 400);
      const sides = me.resOnly ? ['res'] : role === 'owner' ? [...SIDES] : sidesFor(data.sides);
      if (!sides) return json({ error: isOwner ? 'Pick Residential, Commercial, or both.' : 'Pick a side you have access to.' }, 400);
      const pw = tempPassword();
      users[email] = { email, name: String(data.name || '').trim() || email, role, org: myOrg, team, sides, ...(await hashPassword(pw)), ver: 1, mustChange: true, created: new Date(now()).toISOString(), createdBy: me.email };
      await saveUsers(users);
      await deps.onSeats?.(myOrg).catch((e) => console.error('seat sync', myOrg, e.message));
      return json({ user: publicUser(users[email]), tempPassword: pw }, 201);
    }
    const target = users[email];
    if (!target || !onMyTeam(target)) return json({ error: 'No login with that email on your team.' }, 404);
    // Each company keeps at least one owner.
    if (route === 'users/update' && target.role === 'owner' && data.role !== undefined && data.role !== 'owner' && !Object.values(users).some((u) => sameOrg(u) && u.role === 'owner' && u.email !== target.email)) return json({ error: 'A company needs at least one owner.' }, 400);
    if (route === 'users/reset' && method === 'POST') {
      const pw = tempPassword();
      Object.assign(target, await hashPassword(pw), { ver: target.ver + 1, mustChange: true });
      await saveUsers(users);
      return json({ user: publicUser(target), tempPassword: pw });
    }
    if (route === 'users/update' && method === 'POST') {
      if (isOwner && email !== me.email) {
        if (data.role !== undefined) target.role = cleanRole(data.role);
        if (data.team !== undefined) target.team = data.team && teams[data.team] ? data.team : null;
        if (target.role === 'lead' && !target.team) return json({ error: 'Put a team lead on a team.' }, 400);
      }
      if (data.sides !== undefined) {
        const sides = me.resOnly ? ['res'] : sidesFor(data.sides);
        if (!sides && target.role !== 'owner') return json({ error: isOwner ? 'Pick Residential, Commercial, or both.' : 'Pick a side you have access to.' }, 400);
        target.sides = target.role === 'owner' ? [...SIDES] : sides;
      }
      if (target.role === 'owner') target.sides = [...SIDES];
      await saveUsers(users);
      return json({ user: publicUser(target) });
    }
    if (route === 'users/remove' && method === 'POST') {
      if (email === me.email) return json({ error: 'You can’t remove your own login.' }, 400);
      await releaseUserNumber(deps.tw || null, store, users[email]);
      delete users[email];
      await saveUsers(users);
      await deps.onSeats?.(myOrg).catch((e) => console.error('seat sync', myOrg, e.message));
      return json({ ok: true });
    }
  }

  /* ---- API keys (owner only) ---- */
  if (route.startsWith('apikeys')) {
    if (me.role !== 'owner') return json({ error: 'Only the owner can manage API keys.' }, 403);
    const keys = (await ostore.get(KEYS_BLOB, { type: 'json', consistency: 'strong' })) || {};
    if (route === 'apikeys' && method === 'GET') return json(Object.values(keys).filter((k) => !k.revoked).map(publicKey).sort((a, b) => b.created.localeCompare(a.created)));
    const { data } = await readBody(req);
    if (route === 'apikeys' && method === 'POST') {
      const name = String(data.name || '').trim().slice(0, 60);
      if (!name) return json({ error: 'Give the key a name, like the website it\u2019s for.' }, 400);
      const origins = (Array.isArray(data.origins) ? data.origins : String(data.origins || '').split(/[\s,]+/)).map(normOrigin).filter(Boolean).slice(0, 10);
      const k = newKey();
      const id = 'k' + randomBytes(5).toString('hex');
      keys[id] = { id, name, prefix: k.prefix, hash: k.hash, source: String(data.source || 'Website').slice(0, 60), side: data.side === 'com' ? 'com' : 'res', origins: [...new Set(origins)], created: new Date(now()).toISOString(), createdBy: me.email, uses: 0 };
      await ostore.setJSON(KEYS_BLOB, keys);
      return json({ key: k.key, info: publicKey(keys[id]) }, 201);
    }
    const k = keys[String(data.id || '')];
    if (!k || k.revoked) return json({ error: 'No such key.' }, 404);
    if (route === 'apikeys/revoke' && method === 'POST') { k.revoked = true; k.revokedAt = new Date(now()).toISOString(); await ostore.setJSON(KEYS_BLOB, keys); return json({ ok: true }); }
  }

  /* ---- webhooks (owner only) ---- */
  if (route.startsWith('webhooks')) {
    if (me.role !== 'owner') return json({ error: 'Only the owner can manage webhooks.' }, 403);
    const hooks = (await ostore.get(HOOKS_BLOB, { type: 'json', consistency: 'strong' })) || {};
    if (route === 'webhooks' && method === 'GET') return json({ hooks: Object.values(hooks).map(publicHook).sort((a, b) => a.created.localeCompare(b.created)), events: EVENTS });
    const { data } = await readBody(req);
    if (route === 'webhooks' && method === 'POST') {
      const bad = checkUrl(data.url);
      if (bad) return json({ error: bad }, 400);
      const events = (Array.isArray(data.events) ? data.events : []).filter((e) => EVENTS[e]);
      if (!events.length) return json({ error: 'Pick at least one event.' }, 400);
      if (Object.keys(hooks).length >= 10) return json({ error: 'You can have up to 10 webhooks.' }, 400);
      const h = newHook(String(data.url).trim(), events, me.email);
      hooks[h.id] = h;
      await ostore.setJSON(HOOKS_BLOB, hooks);
      return json({ hook: publicHook(h), secret: h.secret }, 201);
    }
    const h = hooks[String(data.id || '')];
    if (!h) return json({ error: 'No such webhook.' }, 404);
    if (route === 'webhooks/delete' && method === 'POST') { delete hooks[h.id]; await ostore.setJSON(HOOKS_BLOB, hooks); return json({ ok: true }); }
    if (route === 'webhooks/test' && method === 'POST') {
      const [r] = await deliver(ostore, 'test', { message: 'Test event from Groundwork. Your webhook is connected.', sample: { firstName: 'Sample', lastName: 'Lead', email: 'sample.lead@example.com', phone: '6025550100', source: 'Test' } }, { company: st.info.name, only: h.id, fetchImpl: deps.fetchImpl || fetch });
      return json({ result: r || null });
    }
  }

  /* ---- platform (the main company's owners only; account facts, never company data) ---- */
  if (route.startsWith('platform')) {
    if (!isPlatformAdmin(me)) return json({ error: 'Not found.' }, 404);
    const { data } = method === 'POST' ? await readBody(req) : { data: {} };
    return handlePlatform(route, method, data, { store, me, json, now, hashPassword, tempPassword, saveUsers, loadUsers, dbFor: deps.dbFor || (() => null), storageFor: deps.storageFor || (() => null), mail: deps.mail, stripe: deps.stripe || null, tw: deps.tw || null, site: new URL(req.url).origin });
  }

  return json({ error: 'Not found.' }, 404);
}
