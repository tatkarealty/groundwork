// Transaction documents. Every request must come from a signed-in user.
import { SECURITY_HEADERS } from '../lib/session.mjs';
import { signedIn } from '../lib/ctx.mjs';
import { handleDocs } from '../lib/docs-core.mjs';
import { makeMail } from '../lib/mail.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json' } });
const readBody = async (req) => { try { return { data: (await req.json()) || {} }; } catch { return { data: {} }; } };

export default async (req) => {
  const c = await signedIn(req, json);
  if (c.error) return c.error;
  const { me, authUsers, db, storage } = c;
  if (req.method !== 'GET') {
    const origin = req.headers.get('origin');
    if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: 'Cross-site request blocked.' }, 403);
  }
  if (!db) return json({ error: 'The database is not connected yet.' }, 503);
  try {
    // Review-link emails come from the company's name at Groundwork's sending address.
    const company = c.orgInfo?.name || 'Groundwork';
    const from = Netlify.env.get('ESIGN_FROM') || '';
    const addr = (from.match(/<([^>]+)>/) || [, from])[1];
    const mail = makeMail({ key: Netlify.env.get('RESEND_API_KEY'), from: addr ? `${company.replace(/[<>"]/g, '')} <${addr}>` : from });
    return await handleDocs(req, { me, db, storage, json, readBody, authUsers, mail, secret: c.secret, base: c.base, company });
  } catch (e) {
    console.error(e);
    return json({ error: 'Something went wrong with that document. Try again.' }, 500);
  }
};

export const config = { path: '/api/docs/*' };
