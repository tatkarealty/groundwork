// E-signing for the team. Every request must come from a signed-in user.
import { SECURITY_HEADERS } from '../lib/session.mjs';
import { signedIn } from '../lib/ctx.mjs';
import { hooksFor } from '../lib/hooks.mjs';
import { makeMail, viaGroundwork } from '../lib/mail.mjs';
import { sameOrigin } from '../lib/auth-core.mjs';
import { handleEsign } from '../lib/esign-core.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json' } });
const readBody = async (req) => { try { return { data: (await req.json()) || {} }; } catch { return { data: {} }; } };

export default async (req) => {
  const c = await signedIn(req, json);
  if (c.error) return c.error;
  const { me, authUsers, db, storage, secret, base: origin } = c;
  if (req.method !== 'GET') {
    if (!sameOrigin(req)) return json({ error: 'Cross-site request blocked.' }, 403);
  }
  if (!db) return json({ error: 'The database is not connected yet.' }, 503);
  const mail = makeMail({ key: Netlify.env.get('RESEND_API_KEY'), from: viaGroundwork(c.orgInfo?.name, Netlify.env.get('ESIGN_FROM')) });
  try {
    return await handleEsign(req, { me, db, storage, mail, json, readBody, secret, origin, authUsers, hooks: hooksFor(c.store, db, c.orgInfo?.name || null) });
  } catch (e) {
    if (e.status && e.status < 500) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: e.status ? e.message : 'Something went wrong. Try again.' }, 500);
  }
};

export const config = { path: '/api/esign/*' };
