// Reports whether the database is connected. Returns no data.
import { makeDb } from '../lib/db.mjs';

export default async () => {
  const db = makeDb({ url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY') });
  let database = 'not_configured';
  if (db) {
    try { await db.count(); database = 'ok'; }
    catch (e) { database = /PGRST205|42P01|does not exist|Could not find the table/.test(e.message) ? 'table_missing' : e.status === 401 || e.status === 403 ? 'bad_key' : 'unreachable'; }
  }
  return new Response(JSON.stringify({ database }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
};

export const config = { path: '/api/health' };
