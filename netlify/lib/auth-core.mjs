// Login, logout, password changes and user management.
// `deps.store` is a Netlify Blobs store (or a test double with get/setJSON/delete).
import { scrypt as _scrypt, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { signSession, sessionCookie, clearCookie, currentUser, SECURITY_HEADERS } from './session.mjs';
import { KEYS_BLOB, newKey, normOrigin, publicKey } from './apikeys.mjs';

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
export const sidesOf = (u) => (u.role === 'owner' || !Array.isArray(u.sides) ? [...SIDES] : u.sides.filter((x) => SIDES.includes(x)));
const cleanSides = (v) => { const a = (Array.isArray(v) ? v : []).filter((x) => SIDES.includes(x)); return a.length ? [...new Set(a)] : null; };
const publicUser = (u) => ({ email: u.email, name: u.name, role: u.role, sides: sidesOf(u), mustChange: !!u.mustChange, created: u.created, lastLogin: u.lastLogin || null });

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
function sameOrigin(req) {
  const origin = req.headers.get('origin');
  if (!origin) return true; // same-origin navigations from some browsers omit it
  try { return new URL(origin).host === new URL(req.url).host; } catch { return false; }
}

export async function handle(req, deps) {
  const { store, secret, ownerSeed } = deps;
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
    if (!email || !password) return redirect('/?error=missing');
    const failKey = 'fail/' + email;
    const fails = (await store.get(failKey, { type: 'json', consistency: 'strong' })) || { n: 0, until: 0 };
    if (fails.until > now()) return redirect('/?error=locked');
    const users = await loadUsers();
    const user = users[email];
    const ok = user ? await checkPassword(password, user) : (await checkPassword(password, DUMMY), false);
    if (!ok) {
      const n = (fails.until && fails.until <= now() ? 0 : fails.n) + 1;
      await store.setJSON(failKey, n >= MAX_FAILS ? { n: 0, until: now() + LOCK_MS } : { n, until: 0 });
      return redirect(n >= MAX_FAILS ? '/?error=locked' : '/?error=invalid');
    }
    if (fails.n) await store.delete(failKey);
    user.lastLogin = new Date(now()).toISOString();
    await saveUsers(users);
    return redirect('/', sessionCookie(await signSession({ e: email, v: user.ver }, secret, now())));
  }

  /* ---- sign out ---- */
  if (route === 'logout' && method === 'POST') return redirect('/', clearCookie());

  /* everything below needs a signed-in user */
  const me = await currentUser(req, secret, loadUsers);
  if (!me) return json({ error: 'Not signed in.' }, 401);

  if (route === 'me' && method === 'GET') return json(publicUser(me));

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

  /* ---- user management (owner only) ---- */
  if (route.startsWith('users')) {
    if (me.role !== 'owner') return json({ error: 'Only the owner can manage logins.' }, 403);
    const users = await loadUsers();
    if (route === 'users' && method === 'GET') return json(Object.values(users).map(publicUser).sort((a, b) => a.name.localeCompare(b.name)));
    const { data } = await readBody(req);
    const email = normEmail(data.email);
    if (route === 'users' && method === 'POST') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Enter a valid email.' }, 400);
      if (users[email]) return json({ error: 'That email already has a login.' }, 409);
      const role = data.role === 'owner' ? 'owner' : 'agent';
      const sides = role === 'owner' ? [...SIDES] : cleanSides(data.sides);
      if (!sides) return json({ error: 'Pick Residential, Commercial, or both.' }, 400);
      const pw = tempPassword();
      users[email] = { email, name: String(data.name || '').trim() || email, role, sides, ...(await hashPassword(pw)), ver: 1, mustChange: true, created: new Date(now()).toISOString() };
      await saveUsers(users);
      return json({ user: publicUser(users[email]), tempPassword: pw }, 201);
    }
    if (!users[email]) return json({ error: 'No login with that email.' }, 404);
    if (route === 'users/reset' && method === 'POST') {
      const pw = tempPassword();
      Object.assign(users[email], await hashPassword(pw), { ver: users[email].ver + 1, mustChange: true });
      await saveUsers(users);
      return json({ user: publicUser(users[email]), tempPassword: pw });
    }
    if (route === 'users/update' && method === 'POST') {
      const u = users[email];
      if (data.role !== undefined && email !== me.email) u.role = data.role === 'owner' ? 'owner' : 'agent';
      if (data.sides !== undefined) {
        const sides = cleanSides(data.sides);
        if (!sides && u.role !== 'owner') return json({ error: 'Pick Residential, Commercial, or both.' }, 400);
        u.sides = u.role === 'owner' ? [...SIDES] : sides;
      }
      await saveUsers(users);
      return json({ user: publicUser(u) });
    }
    if (route === 'users/remove' && method === 'POST') {
      if (email === me.email) return json({ error: 'You can’t remove your own login.' }, 400);
      delete users[email];
      await saveUsers(users);
      return json({ ok: true });
    }
  }

  /* ---- API keys (owner only) ---- */
  if (route.startsWith('apikeys')) {
    if (me.role !== 'owner') return json({ error: 'Only the owner can manage API keys.' }, 403);
    const keys = (await store.get(KEYS_BLOB, { type: 'json', consistency: 'strong' })) || {};
    if (route === 'apikeys' && method === 'GET') return json(Object.values(keys).filter((k) => !k.revoked).map(publicKey).sort((a, b) => b.created.localeCompare(a.created)));
    const { data } = await readBody(req);
    if (route === 'apikeys' && method === 'POST') {
      const name = String(data.name || '').trim().slice(0, 60);
      if (!name) return json({ error: 'Give the key a name, like the website it\u2019s for.' }, 400);
      const origins = (Array.isArray(data.origins) ? data.origins : String(data.origins || '').split(/[\s,]+/)).map(normOrigin).filter(Boolean).slice(0, 10);
      const k = newKey();
      const id = 'k' + randomBytes(5).toString('hex');
      keys[id] = { id, name, prefix: k.prefix, hash: k.hash, source: String(data.source || 'Website').slice(0, 60), side: data.side === 'com' ? 'com' : 'res', origins: [...new Set(origins)], created: new Date(now()).toISOString(), createdBy: me.email, uses: 0 };
      await store.setJSON(KEYS_BLOB, keys);
      return json({ key: k.key, info: publicKey(keys[id]) }, 201);
    }
    const k = keys[String(data.id || '')];
    if (!k || k.revoked) return json({ error: 'No such key.' }, 404);
    if (route === 'apikeys/revoke' && method === 'POST') { k.revoked = true; k.revokedAt = new Date(now()).toISOString(); await store.setJSON(KEYS_BLOB, keys); return json({ ok: true }); }
  }

  return json({ error: 'Not found.' }, 404);
}
