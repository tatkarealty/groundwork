// Sending email and texts to clients. Every request must come from a signed-in user.
import { getStore } from '@netlify/blobs';
import { currentUser, STORE, SECURITY_HEADERS } from '../lib/session.mjs';
import { makeSms, handleComm } from '../lib/comm-core.mjs';
import { mailContext } from '../lib/mail-env.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json' } });
const readBody = async (req) => { try { return { data: (await req.json()) || {} }; } catch { return { data: {} }; } };

export default async (req) => {
  const store = getStore({ name: STORE, consistency: 'strong' });
  let authUsers = {};
  const me = await currentUser(req, Netlify.env.get('GW_SESSION_SECRET'), async () => (authUsers = (await store.get('users', { type: 'json' })) || {}));
  if (!me) return json({ error: 'Not signed in.' }, 401);
  if (me.mustChange) return json({ error: 'Set a new password first.' }, 403);
  const url = new URL(req.url);
  if (req.method !== 'GET') {
    const o = req.headers.get('origin');
    if (o && new URL(o).host !== url.host) return json({ error: 'Cross-site request blocked.' }, 403);
  }
  const mc = mailContext(url.origin);
  if (!mc.db) return json({ error: 'The database is not connected yet.' }, 503);
  const sms = makeSms({ sid: Netlify.env.get('TWILIO_ACCOUNT_SID'), token: Netlify.env.get('TWILIO_AUTH_TOKEN'), service: Netlify.env.get('TWILIO_MESSAGING_SERVICE_SID'), from: Netlify.env.get('TWILIO_FROM_NUMBER') });
  try {
    return await handleComm(req, { ...mc, me, sms, json, readBody, authUsers });
  } catch (e) {
    if (e.status && e.status < 500) return json({ error: e.message }, e.status);
    if (e.status === 502) return json({ error: e.message }, 502);
    console.error(e);
    return json({ error: 'Something went wrong. Try again.' }, 500);
  }
};

export const config = { path: '/api/comm/*' };
