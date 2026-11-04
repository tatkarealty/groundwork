import { getStore } from '@netlify/blobs';
import { STORE } from '../lib/session.mjs';
import { makeDb } from '../lib/db.mjs';
import { handleLead } from '../lib/leads-core.mjs';

export default async (req) => {
  const db = makeDb({ url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY') });
  if (!db) return Response.json({ error: 'Groundwork’s database isn’t connected.' }, { status: 503 });
  try {
    return await handleLead(req, { store: getStore({ name: STORE, consistency: 'strong' }), db });
  } catch (e) {
    console.error(e);
    return Response.json({ error: 'Something went wrong saving the lead. Try again.' }, { status: 500 });
  }
};

export const config = { path: ['/api/v1/leads', '/api/v1/events'] };
