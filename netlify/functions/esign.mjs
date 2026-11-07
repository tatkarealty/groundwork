// E-signing for the team. Every request must come from a signed-in user.
import { getStore } from '@netlify/blobs';
import { currentUser, STORE, SECURITY_HEADERS } from '../lib/session.mjs';
import { makeDb } from '../lib/db.mjs';
import { makeStorage } from '../lib/storage.mjs';
import { makeMail } from '../lib/mail.mjs';
import { handleEsign } from '../lib/esign-core.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json' } });
const readBody = async (req) => { try { return { data: (await req.json()) || {} }; } catch { return { data: {} }; } };

export default async (req) => {
  const secret = Netlify.env.get('GW_SESSION_SECRET');
  const store = getStore({ name: STORE, consistency: 'strong' });
  let authUsers = {};
  const me = await currentUser(req, secret, async () => (authUsers = (await store.get('users', { type: 'json' })) || {}));
  if (!me) return json({ error: 'Not signed in.' }, 401);
  if (me.mustChange) return json({ error: 'Set a new password first.' }, 403);
  const origin = new URL(req.url).origin;
  if (req.method !== 'GET') {
    const o = req.headers.get('origin');
    if (o && new URL(o).host !== new URL(req.url).host) return json({ error: 'Cross-site request blocked.' }, 403);
  }
  const env = { url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY') };
  const db = makeDb(env);
  if (!db) return json({ error: 'The database is not connected yet.' }, 503);
  const mail = makeMail({ key: Netlify.env.get('RESEND_API_KEY'), from: Netlify.env.get('ESIGN_FROM') });
  try {
    return await handleEsign(req, { me, db, storage: makeStorage(env), mail, json, readBody, secret, origin, authUsers });
  } catch (e) {
    if (e.status && e.status < 500) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: e.status ? e.message : 'Something went wrong. Try again.' }, 500);
  }
};

export const config = { path: '/api/esign/*' };
