// Transaction documents. Every request must come from a signed-in user.
import { getStore } from '@netlify/blobs';
import { currentUser, STORE, SECURITY_HEADERS } from '../lib/session.mjs';
import { makeDb } from '../lib/db.mjs';
import { makeStorage } from '../lib/storage.mjs';
import { handleDocs } from '../lib/docs-core.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json' } });
const readBody = async (req) => { try { return { data: (await req.json()) || {} }; } catch { return { data: {} }; } };

export default async (req) => {
  const store = getStore({ name: STORE, consistency: 'strong' });
  let authUsers = {};
  const me = await currentUser(req, Netlify.env.get('GW_SESSION_SECRET'), async () => (authUsers = (await store.get('users', { type: 'json' })) || {}));
  if (!me) return json({ error: 'Not signed in.' }, 401);
  if (me.mustChange) return json({ error: 'Set a new password first.' }, 403);
  if (req.method !== 'GET') {
    const origin = req.headers.get('origin');
    if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: 'Cross-site request blocked.' }, 403);
  }
  const env = { url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY') };
  const db = makeDb(env);
  if (!db) return json({ error: 'The database is not connected yet.' }, 503);
  try {
    return await handleDocs(req, { me, db, storage: makeStorage(env), json, readBody, authUsers });
  } catch (e) {
    console.error(e);
    return json({ error: 'Something went wrong with that document. Try again.' }, 500);
  }
};

export const config = { path: '/api/docs/*' };
