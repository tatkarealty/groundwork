// Shared CRM data. Every request must come from a signed-in user.
import { getStore } from '@netlify/blobs';
import { currentUser, STORE, SECURITY_HEADERS } from '../lib/session.mjs';
import { makeDb, clean } from '../lib/db.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json' } });

export default async (req) => {
  const secret = Netlify.env.get('GW_SESSION_SECRET');
  const store = getStore({ name: STORE, consistency: 'strong' });
  const me = await currentUser(req, secret, () => store.get('users', { type: 'json' }));
  if (!me) return json({ error: 'Not signed in.' }, 401);
  if (me.mustChange) return json({ error: 'Set a new password first.' }, 403);

  const db = makeDb({ url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY') });
  if (!db) return json({ error: 'The database is not connected yet.', code: 'no_db' }, 503);

  try {
    if (req.method === 'GET') return json({ records: await db.all() });
    if (req.method === 'POST') {
      const origin = req.headers.get('origin');
      if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: 'Cross-site request blocked.' }, 403);
      const body = await req.json().catch(() => ({}));
      const upserts = clean(body.upserts, true);
      const deletes = clean(body.deletes, false);
      if (upserts.length) await db.upsert(upserts, me.email);
      if (deletes.length) await db.remove(deletes);
      return json({ ok: true, saved: upserts.length, deleted: deletes.length });
    }
    return json({ error: 'Not found.' }, 404);
  } catch (e) {
    console.error(e);
    const missing = /relation .* does not exist|Could not find the table|PGRST205|42P01/.test(e.message);
    return json({ error: missing ? 'The database table is missing. Run the setup SQL in Supabase.' : 'The database could not be reached. Try again.', code: missing ? 'no_table' : 'db_error' }, 502);
  }
};

export const config = { path: '/api/data' };
