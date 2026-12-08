// Runs before every page. Signed-out visitors get the public home page (/) or the sign-in
// page (/login); nobody gets the app until they're signed in to an active company.
import { getStore } from '@netlify/blobs';
import { currentUser, readCookie, STORE, SECURITY_HEADERS } from '../lib/session.mjs';
import { loginPage, setPasswordPage, unavailablePage, blockedPage, setupPage, forgotPage, trialEndedPage } from '../lib/pages.mjs';
import { peekSetupToken } from '../lib/setup-link.mjs';
import { termsPage, privacyPage } from '../lib/legal.mjs';
import { welcomeFlowPage } from '../lib/welcome-page.mjs';
import { homePage, SITE } from '../lib/home.mjs';
import { LANDING, LINKS } from '../lib/landing.mjs';

const page = (html, status, extra = {}) => new Response(html, { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8', ...extra } });
const text = (body, type) => new Response(body, { status: 200, headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600' } });
const NOINDEX = { 'X-Robots-Tag': 'noindex, nofollow' };

// What search engines may crawl. App, sign-in and one-time links stay out of results.
const ROBOTS = `User-agent: *
Allow: /
Disallow: /api/
Disallow: /sign/
Disallow: /o/
Disallow: /setup
Disallow: /welcome

Sitemap: ${SITE}/sitemap.xml
`;
// Public marketing pages. Add new landing pages here so Google finds them.
const PUBLIC_PAGES = [['/', '1.0', 'weekly'], ...LINKS.map(([p]) => [p, '0.8', 'monthly']), ['/terms', '0.3', 'yearly'], ['/privacy', '0.3', 'yearly']];
const SITEMAP_DATE = '2026-11-18';
const SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PUBLIC_PAGES.map(([p, pr, f]) => `  <url><loc>${SITE}${p}</loc><lastmod>${SITEMAP_DATE}</lastmod><changefreq>${f}</changefreq><priority>${pr}</priority></url>`).join('\n')}
</urlset>
`;

const to = (loc) => new Response(null, { status: 302, headers: { ...SECURITY_HEADERS, Location: loc } });

export default async (req, context) => {
  const secret = Netlify.env.get('GW_SESSION_SECRET');
  if (!secret) return page(unavailablePage(), 503);

  const url = new URL(req.url);
  // The iPhone app (mobile/) adds GroundworkApp/<n> to its user agent.
  const inApp = /\bGroundworkApp\//.test(req.headers.get('user-agent') || '');
  if (url.pathname === '/robots.txt') return text(ROBOTS, 'text/plain; charset=utf-8');
  if (url.pathname === '/sitemap.xml') return text(SITEMAP, 'application/xml; charset=utf-8');
  // Public landing pages for search, the same for everyone.
  const landing = LANDING[url.pathname.replace(/\/+$/, '')];
  if (landing) return page(landing(), 200, { 'Cache-Control': 'public, max-age=0, must-revalidate' });
  // App links inside another company's emails look like /o/<company>/#tx-…; the browser
  // keeps the #part through this redirect.
  if (/^\/o\/[^/]+\/?$/.test(url.pathname)) return to('/');

  const store = getStore({ name: STORE, consistency: 'strong' });
  // Public pages that work whether or not someone is signed in.
  if (url.pathname === '/terms') return page(termsPage(), 200, { 'Cache-Control': 'public, max-age=0, must-revalidate' });
  if (url.pathname === '/privacy') return page(privacyPage(), 200, { 'Cache-Control': 'public, max-age=0, must-revalidate' });
  if (url.pathname === '/setup') {
    const t = url.searchParams.get('t') || '';
    return page(setupPage(t, url.searchParams.get('error'), await peekSetupToken(store, t)), 200, { 'Referrer-Policy': 'same-origin', ...NOINDEX });
  }
  if (url.pathname === '/forgot') return page(forgotPage(url.searchParams.get('sent') === '1'), 200, NOINDEX);
  if (url.pathname === '/welcome') return page(welcomeFlowPage(), 200, { 'Referrer-Policy': 'same-origin', ...NOINDEX });
  const user = await currentUser(req, secret, () => store.get('users', { type: 'json' }));

  if (!user) {
    const err = url.searchParams.get('error');
    if (url.pathname === '/login') return page(loginPage(err || (readCookie(req) ? 'expired' : null)), 200, NOINDEX);
    // The app has no marketing home page: signed-out people go straight to sign-in.
    if (url.pathname === '/' && inApp) return to('/login' + (err ? '?error=' + encodeURIComponent(err) : ''));
    if (url.pathname === '/' && !err && !readCookie(req)) return page(homePage({ billing: !!Netlify.env.get('STRIPE_SECRET_KEY') }), 200, { 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Robots-Tag': 'all' });
    if (url.pathname === '/' && err) return to('/login?error=' + encodeURIComponent(err));
    if (url.pathname === '/' ) return page(loginPage('expired'), 401);
    return to('/login');
  }
  if (url.pathname === '/login') return to('/');

  if (user.org && user.org !== 'main') {
    const org = ((await store.get('orgs', { type: 'json' })) || {})[user.org];
    if (!org || org.status !== 'active') return page(blockedPage(user, org?.status === 'suspended' ? 'suspended' : 'deleted', { billing: org?.pausedFor === 'billing' }), 403);
    if (org.trial && !org.billing?.subscription && Date.now() > Date.parse(org.trial.endsAt) && !user.mustChange) return page(trialEndedPage(user, org, !!Netlify.env.get('STRIPE_SECRET_KEY'), inApp), 402);
  }
  if (user.mustChange) return page(setPasswordPage(user, url.searchParams.get('pwerror')), 200);

  const res = await context.next();
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
};

export const config = { path: '/*', excludedPath: ['/api/*', '/sign/*', '/assets/*', '/p/*', '/b/*', '/r/*', '/o/*/p/*', '/o/*/b/*', '/o/*/r/*', '/o/*/api/*', '/o/*/sign/*'], onError: 'fail' };
