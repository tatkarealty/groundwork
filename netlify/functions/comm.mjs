// Sending email and texts to clients. Every request must come from a signed-in user.
import { SECURITY_HEADERS } from '../lib/session.mjs';
import { signedIn } from '../lib/ctx.mjs';
import { handleComm } from '../lib/comm-core.mjs';
import { makeTwilio } from '../lib/phone.mjs';
import { sameOrigin } from '../lib/auth-core.mjs';
import { mailContext } from '../lib/mail-env.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json' } });
const readBody = async (req) => { try { return { data: (await req.json()) || {} }; } catch { return { data: {} }; } };

export default async (req) => {
  const c = await signedIn(req, json);
  if (c.error) return c.error;
  const { me, authUsers, org } = c;
  const url = new URL(req.url);
  if (req.method !== 'GET') {
    if (!sameOrigin(req)) return json({ error: 'Cross-site request blocked.' }, 403);
  }
  const mc = mailContext(url.origin, org);
  if (!mc.db) return json({ error: 'The database is not connected yet.' }, 503);
  const tw = makeTwilio({ sid: Netlify.env.get('TWILIO_ACCOUNT_SID'), token: Netlify.env.get('TWILIO_AUTH_TOKEN'), service: Netlify.env.get('TWILIO_MESSAGING_SERVICE_SID'), from: Netlify.env.get('TWILIO_FROM_NUMBER') });
  try {
    return await handleComm(req, { ...mc, me, tw, rawStore: c.rawStore, org, site: url.origin, company: c.orgInfo?.name || null, json, readBody, authUsers });
  } catch (e) {
    if (e.status && e.status < 500) return json({ error: e.message }, e.status);
    if (e.status === 502) return json({ error: e.message }, 502);
    console.error(e);
    return json({ error: 'Something went wrong. Try again.' }, 500);
  }
};

export const config = { path: '/api/comm/*' };
