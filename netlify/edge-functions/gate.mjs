// Runs before every page. Signed-out visitors get the public home page (/) or the sign-in
// page (/login); nobody gets the app until they're signed in to an active company.
import { getStore } from '@netlify/blobs';
import { currentUser, readCookie, STORE, SECURITY_HEADERS } from '../lib/session.mjs';
import { loginPage, setPasswordPage, unavailablePage, blockedPage, setupPage, forgotPage, trialEndedPage } from '../lib/pages.mjs';
import { peekSetupToken } from '../lib/setup-link.mjs';
import { termsPage, privacyPage } from '../lib/legal.mjs';
import { welcomeFlowPage } from '../lib/welcome-page.mjs';
import { homePage } from '../lib/home.mjs';

const page = (html, status, extra = {}) => new Response(html, { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8', ...extra } });
const to = (loc) => new Response(null, { status: 302, headers: { ...SECURITY_HEADERS, Location: loc } });

export default async (req, context) => {
  const secret = Netlify.env.get('GW_SESSION_SECRET');
  if (!secret) return page(unavailablePage(), 503);

  const url = new URL(req.url);
  // App links inside another company's emails look like /o/<company>/#tx-…; the browser
  // keeps the #part through this redirect.
  if (/^\/o\/[^/]+\/?$/.test(url.pathname)) return to('/');

  const store = getStore({ name: STORE, consistency: 'strong' });
  // Public pages that work whether or not someone is signed in.
  if (url.pathname === '/terms') return page(termsPage(), 200, { 'Cache-Control': 'public, max-age=0, must-revalidate' });
  if (url.pathname === '/privacy') return page(privacyPage(), 200, { 'Cache-Control': 'public, max-age=0, must-revalidate' });
  if (url.pathname === '/setup') {
    const t = url.searchParams.get('t') || '';
    return page(setupPage(t, url.searchParams.get('error'), await peekSetupToken(store, t)), 200, { 'Referrer-Policy': 'no-referrer' });
  }
  if (url.pathname === '/forgot') return page(forgotPage(url.searchParams.get('sent') === '1'), 200);
  if (url.pathname === '/welcome') return page(welcomeFlowPage(), 200, { 'Referrer-Policy': 'no-referrer' });
  const user = await currentUser(req, secret, () => store.get('users', { type: 'json' }));

  if (!user) {
    const err = url.searchParams.get('error');
    if (url.pathname === '/login') return page(loginPage(err || (readCookie(req) ? 'expired' : null)), 200);
    if (url.pathname === '/' && !err && !readCookie(req)) return page(homePage({ billing: !!Netlify.env.get('STRIPE_SECRET_KEY') }), 200, { 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Robots-Tag': 'all' });
    if (url.pathname === '/' && err) return to('/login?error=' + encodeURIComponent(err));
    if (url.pathname === '/' ) return page(loginPage('expired'), 401);
    return to('/login');
  }
  if (url.pathname === '/login') return to('/');

  if (user.org && user.org !== 'main') {
    const org = ((await store.get('orgs', { type: 'json' })) || {})[user.org];
    if (!org || org.status !== 'active') return page(blockedPage(user, org?.status === 'suspended' ? 'suspended' : 'deleted', { billing: org?.pausedFor === 'billing' }), 403);
    if (org.trial && !org.billing?.subscription && Date.now() > Date.parse(org.trial.endsAt) && !user.mustChange) return page(trialEndedPage(user, org, !!Netlify.env.get('STRIPE_SECRET_KEY')), 402);
  }
  if (user.mustChange) return page(setPasswordPage(user, url.searchParams.get('pwerror')), 200);

  const res = await context.next();
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
};

export const config = { path: '/*', excludedPath: ['/api/*', '/sign/*', '/assets/*', '/p/*', '/b/*', '/r/*', '/o/*/p/*', '/o/*/b/*', '/o/*/r/*', '/o/*/api/*', '/o/*/sign/*'], onError: 'fail' };
