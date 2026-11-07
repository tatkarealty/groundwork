// Runs before every page. Nobody gets the app until they're signed in.
import { getStore } from '@netlify/blobs';
import { currentUser, readCookie, STORE, SECURITY_HEADERS } from '../lib/session.mjs';
import { loginPage, setPasswordPage, unavailablePage } from '../lib/pages.mjs';

const page = (html, status) => new Response(html, { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8' } });

export default async (req, context) => {
  const secret = Netlify.env.get('GW_SESSION_SECRET');
  if (!secret) return page(unavailablePage(), 503);

  const url = new URL(req.url);
  const store = getStore({ name: STORE, consistency: 'strong' });
  const user = await currentUser(req, secret, () => store.get('users', { type: 'json' }));

  if (!user) {
    const err = url.searchParams.get('error') || (readCookie(req) ? 'expired' : null);
    return page(loginPage(err), 401);
  }
  if (user.mustChange) return page(setPasswordPage(user, url.searchParams.get('pwerror')), 200);

  const res = await context.next();
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
};

export const config = { path: '/*', excludedPath: ['/api/*', '/sign/*'], onError: 'fail' };
