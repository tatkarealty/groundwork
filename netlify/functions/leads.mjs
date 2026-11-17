// Lead intake for websites and tools. Another company's endpoint is /o/<company>/api/v1/leads,
// and its keys only exist in that company's key list.
import { getStore } from '@netlify/blobs';
import { STORE } from '../lib/session.mjs';
import { makeDb } from '../lib/db.mjs';
import { handleLead } from '../lib/leads-core.mjs';
import { orgFromPath, scopeStore, orgStatus } from '../lib/tenant.mjs';
import { hooksFor } from '../lib/hooks.mjs';

export default async (req) => {
  const { org } = orgFromPath(new URL(req.url).pathname);
  if (!org) return Response.json({ error: 'Not found.' }, { status: 404 });
  const raw = getStore({ name: STORE, consistency: 'strong' });
  const st = await orgStatus(raw, { org });
  if (st.blocked) return Response.json({ error: 'This account isn’t active.' }, { status: 403 });
  const db = makeDb({ url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY'), org });
  if (!db) return Response.json({ error: 'Groundwork’s database isn’t connected.' }, { status: 503 });
  try {
    const store = scopeStore(raw, org);
    return await handleLead(req, { store, db, hooks: hooksFor(store, db, st.info.name) });
  } catch (e) {
    console.error(e);
    return Response.json({ error: 'Something went wrong saving the lead. Try again.' }, { status: 500 });
  }
};

export const config = { path: ['/api/v1/leads', '/api/v1/events', '/o/*/api/v1/leads', '/o/*/api/v1/events'] };
