// /api/billing/*: checkout (public), webhook (Stripe), status and portal (signed-in owner).
import { currentUser, SECURITY_HEADERS } from './session.mjs';
import { orgStatus } from './tenant.mjs';
import { startCheckout, startTrial, handleWebhook, ownerBilling, welcomeHandoff } from './billing.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json' } });
const sameOrigin = (req) => { const o = req.headers.get('origin'); if (!o) return true; try { return new URL(o).host === new URL(req.url).host; } catch { return false; } };

export async function handleBilling(req, deps) {
  const { store, secret, stripe, webhookSecret, mail, dbFor, hashPassword } = deps;
  const now = deps.now || Date.now;
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/billing\/?/, '').replace(/\/$/, '');
  const method = req.method.toUpperCase();
  const origin = url.origin;
  try {
    if (route === 'webhook' && method === 'POST') return await handleWebhook(await req.text(), req.headers.get('stripe-signature'), { store, stripe, secret: webhookSecret, now, json, mail, origin, dbFor, hashPassword });
    if (method !== 'GET' && !sameOrigin(req)) return json({ error: 'Cross-site request blocked.' }, 403);
    if (route === 'checkout' && method === 'POST') {
      const data = await req.json().catch(() => ({}));
      return await startCheckout(data, { store, stripe, now, ip: req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for'), origin, json });
    }
    if (route === 'trial' && method === 'POST') {
      const data = await req.json().catch(() => ({}));
      return await startTrial(data, { store, stripe, now, ip: req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for'), origin, json, mail, dbFor, hashPassword });
    }
    if (route === 'enabled' && method === 'GET') return json({ enabled: !!stripe });
    if (route === 'welcome' && method === 'GET') return await welcomeHandoff(url.searchParams.get('session'), { store, stripe, now, json, mail, origin, dbFor, hashPassword });
    if (!secret) return json({ error: 'Sign-in is not configured.' }, 503);
    const me = await currentUser(req, secret, () => store.get('users', { type: 'json', consistency: 'strong' }));
    if (!me) return json({ error: 'Not signed in.' }, 401);
    if (me.mustChange) return json({ error: 'Set a new password first.' }, 403);
    // A company paused for billing can still reach its billing page to fix the card.
    const st = await orgStatus(store, me);
    if (st.blocked === 'deleted') return json({ error: 'This company’s account isn’t active.' }, 403);
    return await ownerBilling(route, method, { me, store, stripe, origin, json });
  } catch (e) {
    console.error('billing', route, e.status || '', e.message);
    if (route === 'webhook') return json({ error: 'Temporary problem; Stripe will retry.' }, 500);
    return json({ error: e.stripe?.message ? `Stripe: ${e.stripe.message}` : 'Billing is having trouble right now. Try again in a minute.' }, 502);
  }
}
